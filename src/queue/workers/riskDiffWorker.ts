import { Worker, Job } from 'bullmq';
import { redis, riskDiffQueue } from '../index.js';
import { resolveCIK } from '../../services/sec/cikResolver.js';
import { get10KFilings, getAccessionNoDashes } from '../../services/sec/submissions.js';
import { get10KHtmls, buildFilingUrl } from '../../services/sec/archives.js';
import { extractRiskFactors } from '../../services/parsing/riskExtractor.js';
import { chunkByHeadings } from '../../services/parsing/chunker.js';
import { buildRiskDiffReport } from '../../services/diff/reportBuilder.js';
import * as companiesRepo from '../../db/repositories/companiesRepo.js';
import * as filingsRepo from '../../db/repositories/filingsRepo.js';
import * as sectionsRepo from '../../db/repositories/sectionsRepo.js';
import * as reportsRepo from '../../db/repositories/reportsRepo.js';
import * as jobsRepo from '../../db/repositories/jobsRepo.js';

export interface RiskDiffJobData {
  cikOrTicker: string;
  jobId?: string;
}

/**
 * Process a risk diff job
 */
async function processRiskDiff(job: Job<RiskDiffJobData>): Promise<string> {
  const { cikOrTicker, jobId } = job.data;

  // Update job status if jobId provided
  if (jobId) {
    await jobsRepo.updateJobStatus(jobId, 'running');
  }

  try {
    // Step 1: Resolve CIK
    const companyInfo = await resolveCIK(cikOrTicker);
    const { cik, ticker, name } = companyInfo;

    // Upsert company in database
    await companiesRepo.upsertCompany(cik, ticker, name);

    // Step 2: Check for existing report (cache check)
    const latestFiling = await filingsRepo.getLatest10K(cik);
    if (latestFiling) {
      const priorFiling = await filingsRepo.getPrior10K(cik, latestFiling.filedAt);
      if (priorFiling) {
        const existingReport = await reportsRepo.getReportByFilings(
          latestFiling.id,
          priorFiling.id
        );
        if (existingReport) {
          // Report already exists, return it
          if (jobId) {
            await jobsRepo.updateJobStatus(jobId, 'done');
          }
          return existingReport.id;
        }
      }
    }

    // Step 3: Get 10-K filings from SEC
    const { latest, prior } = await get10KFilings(cik);

    if (!latest) {
      throw new Error(`No 10-K filing found for CIK ${cik}`);
    }

    if (!prior) {
      throw new Error(`No prior 10-K filing found for CIK ${cik}`);
    }

    // Step 4: Download HTML
    const { latestHtml, priorHtml } = await get10KHtmls(cik, latest, prior);

    // Step 5: Extract Risk Factors
    const latestExtraction = extractRiskFactors(latestHtml);
    const priorExtraction = extractRiskFactors(priorHtml);

    if (!latestExtraction.success || !priorExtraction.success) {
      throw new Error('Failed to extract Risk Factors from one or both filings');
    }

    // Step 6: Chunk the text
    const latestChunks = chunkByHeadings(latestExtraction.cleanText);
    const priorChunks = chunkByHeadings(priorExtraction.cleanText);

    // Step 7: Store filings and sections
    const latestAccessionNoDashes = getAccessionNoDashes(latest.accessionNumber);
    const priorAccessionNoDashes = getAccessionNoDashes(prior.accessionNumber);

    const latestFilingRecord = await filingsRepo.createFiling(
      cik,
      latest.form,
      new Date(latest.filingDate),
      latestAccessionNoDashes,
      latest.primaryDocument,
      buildFilingUrl(cik, latest.accessionNumber, latest.primaryDocument)
    );

    const priorFilingRecord = await filingsRepo.createFiling(
      cik,
      prior.form,
      new Date(prior.filingDate),
      priorAccessionNoDashes,
      prior.primaryDocument,
      buildFilingUrl(cik, prior.accessionNumber, prior.primaryDocument)
    );

    await sectionsRepo.upsertFilingSection(
      latestFilingRecord.id,
      'ITEM_1A_RISK_FACTORS',
      latestExtraction.rawHtml,
      latestExtraction.rawText,
      latestExtraction.cleanText,
      latestChunks
    );

    await sectionsRepo.upsertFilingSection(
      priorFilingRecord.id,
      'ITEM_1A_RISK_FACTORS',
      priorExtraction.rawHtml,
      priorExtraction.rawText,
      priorExtraction.cleanText,
      priorChunks
    );

    // Step 8: Build diff report
    const report = buildRiskDiffReport({
      company: { cik, ticker, name },
      latestFiling: {
        form: latest.form,
        filedAt: latest.filingDate,
        accession: latestAccessionNoDashes,
      },
      priorFiling: {
        form: prior.form,
        filedAt: prior.filingDate,
        accession: priorAccessionNoDashes,
      },
      latestChunks,
      priorChunks,
    });

    // Step 9: Store report
    const reportRecord = await reportsRepo.createReport(
      cik,
      latestFilingRecord.id,
      priorFilingRecord.id,
      'RISK_DIFF',
      report
    );

    // Update job status and store report_id directly on the job
    if (jobId) {
      await jobsRepo.updateJobStatus(jobId, 'done');
      await jobsRepo.setJobReportId(jobId, reportRecord.id);
    }

    return reportRecord.id;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    if (jobId) {
      await jobsRepo.updateJobStatus(jobId, 'failed', errorMessage);
    }

    throw error;
  }
}

// Create worker
export const riskDiffWorker = new Worker<RiskDiffJobData>(
  'risk-diff',
  async (job) => {
    return processRiskDiff(job);
  },
  {
    connection: redis,
    concurrency: 2, // Process 2 jobs at a time
  }
);

// Worker event handlers
riskDiffWorker.on('completed', (job) => {
  console.log(`Job ${job.id} completed`);
});

riskDiffWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed:`, err);
});

riskDiffWorker.on('error', (err) => {
  console.error('Worker error:', err);
});
