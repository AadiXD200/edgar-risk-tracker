import { Worker, Job } from 'bullmq';
import { redis, riskDiffQueue } from '../index.js';
import { resolveCIK } from '../../services/sec/cikResolver.js';
import { get10KFilings, getAccessionNoDashes } from '../../services/sec/submissions.js';
import { get10KHtmls, buildFilingUrl } from '../../services/sec/archives.js';
import { extractRiskFactors } from '../../services/parsing/riskExtractor.js';
import { chunkByHeadings } from '../../services/parsing/chunker.js';
import { buildRiskDiffReport } from '../../services/diff/reportBuilder.js';
import { matchChunksBySimilarity } from '../../services/diff/matcher.js';
import { generateBatchEmbeddings } from '../../services/embeddings/embeddingService.js';
import { classifyRiskBatch } from '../../services/intelligence/riskClassifier.js';
import { fetchFinancialMetrics } from '../../services/sec/xbrlService.js';
import * as companiesRepo from '../../db/repositories/companiesRepo.js';
import * as filingsRepo from '../../db/repositories/filingsRepo.js';
import * as sectionsRepo from '../../db/repositories/sectionsRepo.js';
import * as reportsRepo from '../../db/repositories/reportsRepo.js';
import * as jobsRepo from '../../db/repositories/jobsRepo.js';
import * as classificationsRepo from '../../db/repositories/classificationsRepo.js';
import * as financialsRepo from '../../db/repositories/financialsRepo.js';
import { query } from '../../db/index.js';

export interface RiskDiffJobData {
  cikOrTicker: string;
  jobId?: string;
}

async function processRiskDiff(job: Job<RiskDiffJobData>): Promise<string> {
  const { cikOrTicker, jobId } = job.data;

  if (jobId) await jobsRepo.updateJobStatus(jobId, 'running');

  try {
    // Step 1: Resolve CIK
    const companyInfo = await resolveCIK(cikOrTicker);
    const { cik, ticker, name } = companyInfo;
    await companiesRepo.upsertCompany(cik, ticker, name);

    // Step 2: Cache check
    const latestFiling = await filingsRepo.getLatest10K(cik);
    if (latestFiling) {
      const priorFiling = await filingsRepo.getPrior10K(cik, latestFiling.filedAt);
      if (priorFiling) {
        const existingReport = await reportsRepo.getReportByFilings(latestFiling.id, priorFiling.id);
        if (existingReport) {
          if (jobId) await jobsRepo.updateJobStatus(jobId, 'done');
          return existingReport.id;
        }
      }
    }

    // Step 3: Fetch 10-K filings
    const { latest, prior } = await get10KFilings(cik);
    if (!latest) throw new Error(`No 10-K filing found for CIK ${cik}`);
    if (!prior)  throw new Error(`No prior 10-K filing found for CIK ${cik}`);

    // Step 4: Download HTML
    const { latestHtml, priorHtml } = await get10KHtmls(cik, latest, prior);

    // Step 5: Extract Risk Factors
    const latestExtraction = extractRiskFactors(latestHtml);
    const priorExtraction  = extractRiskFactors(priorHtml);
    if (!latestExtraction.success || !priorExtraction.success) {
      throw new Error('Failed to extract Risk Factors from one or both filings');
    }

    // Step 6: Chunk
    const latestChunks = chunkByHeadings(latestExtraction.cleanText);
    const priorChunks  = chunkByHeadings(priorExtraction.cleanText);

    // Step 7: Generate embeddings for semantic matching
    const [latestEmbeddings, priorEmbeddings] = await Promise.all([
      generateBatchEmbeddings(latestChunks.map((c) => c.text)),
      generateBatchEmbeddings(priorChunks.map((c) => c.text)),
    ]);

    // Step 8: Store filings + sections
    const latestAccessionNoDashes = getAccessionNoDashes(latest.accessionNumber);
    const priorAccessionNoDashes  = getAccessionNoDashes(prior.accessionNumber);

    const latestFilingRecord = await filingsRepo.createFiling(
      cik, latest.form, new Date(latest.filingDate),
      latestAccessionNoDashes, latest.primaryDocument,
      buildFilingUrl(cik, latest.accessionNumber, latest.primaryDocument)
    );
    const priorFilingRecord = await filingsRepo.createFiling(
      cik, prior.form, new Date(prior.filingDate),
      priorAccessionNoDashes, prior.primaryDocument,
      buildFilingUrl(cik, prior.accessionNumber, prior.primaryDocument)
    );

    const latestSectionRecord = await sectionsRepo.upsertFilingSection(
      latestFilingRecord.id, 'ITEM_1A_RISK_FACTORS',
      latestExtraction.rawHtml, latestExtraction.rawText,
      latestExtraction.cleanText, latestChunks
    );
    await sectionsRepo.upsertFilingSection(
      priorFilingRecord.id, 'ITEM_1A_RISK_FACTORS',
      priorExtraction.rawHtml, priorExtraction.rawText,
      priorExtraction.cleanText, priorChunks
    );

    // Step 9: Store embeddings on filing_sections
    if (latestSectionRecord?.id) {
      for (let i = 0; i < latestChunks.length; i++) {
        await query(
          `UPDATE filing_sections SET embedding = $1 WHERE id = $2`,
          [`[${latestEmbeddings[i].join(',')}]`, latestSectionRecord.id]
        ).catch(() => {}); // pgvector may not be installed — silently skip
      }
    }

    // Step 10: Semantic diff (falls back to Levenshtein if embeddings failed)
    const useSemanticMatch =
      latestEmbeddings.length === latestChunks.length &&
      priorEmbeddings.length === priorChunks.length;

    const report = buildRiskDiffReport({
      company: { cik, ticker, name },
      latestFiling: { form: latest.form, filedAt: latest.filingDate, accession: latestAccessionNoDashes },
      priorFiling:  { form: prior.form,  filedAt: prior.filingDate,  accession: priorAccessionNoDashes  },
      latestChunks,
      priorChunks,
      ...(useSemanticMatch ? { latestEmbeddings, priorEmbeddings } : {}),
    });

    // Step 11: Classify risks with Gemini (best-effort — skipped if no API key)
    const allChunksToClassify = [
      ...report.newItems.map((r) => latestChunks[r.sourceRef.chunkIndex]?.text ?? ''),
      ...report.changedItems.map((r) => latestChunks[r.sourceRef.chunkIndex]?.text ?? ''),
    ].filter(Boolean);

    const classifications = await classifyRiskBatch(allChunksToClassify);

    // Attach classifications to report items
    const enrichedReport = {
      ...report,
      newItems: report.newItems.map((item, i) => ({
        ...item,
        intelligence: classifications[i] ?? null,
      })),
      changedItems: report.changedItems.map((item, i) => ({
        ...item,
        intelligence: classifications[report.newItems.length + i] ?? null,
      })),
    };

    // Step 12: Store classifications in DB
    if (latestSectionRecord?.id) {
      const allItems = [...report.newItems, ...report.changedItems];
      for (let i = 0; i < allItems.length; i++) {
        const cls = classifications[i];
        if (cls) {
          await classificationsRepo.upsertClassification(
            latestSectionRecord.id,
            allItems[i].sourceRef.chunkIndex,
            cls
          ).catch(() => {});
        }
      }
    }

    // Step 13: Fetch & store XBRL financial metrics (best-effort)
    try {
      const metrics = await fetchFinancialMetrics(cik);
      await financialsRepo.upsertFinancialMetrics(metrics);
    } catch { /* XBRL not critical */ }

    // Step 14: Store report
    const reportRecord = await reportsRepo.createReport(
      cik, latestFilingRecord.id, priorFilingRecord.id, 'RISK_DIFF', enrichedReport
    );

    if (jobId) {
      await jobsRepo.updateJobStatus(jobId, 'done');
      await jobsRepo.setJobReportId(jobId, reportRecord.id);
    }

    return reportRecord.id;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (jobId) await jobsRepo.updateJobStatus(jobId, 'failed', errorMessage);
    throw error;
  }
}

export const riskDiffWorker = new Worker<RiskDiffJobData>(
  'risk-diff',
  async (job) => processRiskDiff(job),
  { connection: redis, concurrency: 2 }
);

riskDiffWorker.on('completed', (job) => console.log(`Job ${job.id} completed`));
riskDiffWorker.on('failed',    (job, err) => console.error(`Job ${job?.id} failed:`, err));
riskDiffWorker.on('error',     (err) => console.error('Worker error:', err));
