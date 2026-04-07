import * as crypto from 'crypto';
import { resolveCIK } from '../sec/cikResolver.js';
import { getCompanySubmissions } from '../sec/submissions.js';
import { get10KHtmls } from '../sec/archives.js';
import { extractRiskFactors } from '../parsing/riskExtractor.js';
import { chunkByHeadings } from '../parsing/chunker.js';
import { generateBatchEmbeddings, cosineSimilarity } from '../embeddings/embeddingService.js';
import { classifyRiskBatch } from './riskClassifier.js';
import type { Chunk } from '../../types/index.js';
import { query } from '../../db/index.js';

export interface TimelineEntry {
  year: number;
  summary: string;
  severity: number | null;
  categories: string[];
}

export interface RiskTimelineItem {
  fingerprint: string;
  firstSeen: string;
  lastSeen: string;
  status: 'active' | 'removed' | 'evolved';
  categories: string[];
  severity: number | null;
  evolution: TimelineEntry[];
}

export interface CompanyTimeline {
  cik: string;
  ticker: string | null;
  name: string | null;
  risks: RiskTimelineItem[];
}

const SIMILARITY_THRESHOLD = 0.75; // cosine similarity to consider same risk across years

function chunkFingerprint(text: string): string {
  // Normalise and hash — stable identifier for a risk across years
  const normalised = text.toLowerCase().replace(/\s+/g, ' ').trim().substring(0, 500);
  return crypto.createHash('sha256').update(normalised).digest('hex').substring(0, 16);
}

interface FilingWithHtml {
  year: number;
  filedAt: string;
  chunks: Chunk[];
  embeddings: number[][];
}

/**
 * Build a multi-year risk timeline for a company.
 * Fetches ALL available 10-K filings, extracts chunks, embeds them,
 * then tracks each risk across years using cosine similarity.
 */
export async function buildTimeline(cik: string): Promise<CompanyTimeline> {
  const company = await resolveCIK(cik);
  const submissions = await getCompanySubmissions(cik);

  // Collect all 10-K filings, sorted oldest → newest
  const allFilings = (submissions.filings?.recent ?? [])
    .filter((f: any) => f.form === '10-K')
    .sort((a: any, b: any) => a.filingDate.localeCompare(b.filingDate));

  if (allFilings.length === 0) {
    return { cik, ticker: company.ticker, name: company.name, risks: [] };
  }

  // Process each filing: extract, chunk, embed
  const processed: FilingWithHtml[] = [];
  for (const filing of allFilings.slice(-10)) { // Max 10 years to stay within rate limits
    try {
      // We need both latest and "prior" pointers — use the filing itself as "latest"
      // and a dummy prior to reuse get10KHtmls
      const url = `https://www.sec.gov/Archives/edgar/data/${parseInt(cik)}/` +
        `${filing.accessionNumber.replace(/-/g, '')}/${filing.primaryDocument}`;
      const html = await fetch(url, {
        headers: { 'User-Agent': 'EDGARRiskTracker/0.1 (aadi104610@gmail.com)' },
      }).then((r) => r.text());

      const extraction = extractRiskFactors(html);
      if (!extraction.success) continue;

      const chunks = chunkByHeadings(extraction.cleanText);
      if (chunks.length === 0) continue;

      const embeddings = await generateBatchEmbeddings(chunks.map((c) => c.text));
      processed.push({
        year: new Date(filing.filingDate).getFullYear(),
        filedAt: filing.filingDate,
        chunks,
        embeddings,
      });
    } catch {
      // Skip filings that fail to download/parse
      continue;
    }
  }

  if (processed.length === 0) {
    return { cik, ticker: company.ticker, name: company.name, risks: [] };
  }

  // Track risk evolution across years
  // Each tracked risk: fingerprint → { evolution entries, embedding centroid }
  interface TrackedRisk {
    fingerprint: string;
    firstSeen: string;
    lastSeen: string;
    centroid: number[];   // Running average embedding
    evolution: TimelineEntry[];
    categories: string[];
    severity: number | null;
  }

  const tracked = new Map<string, TrackedRisk>();
  const seenThisYear = new Set<string>();

  for (const filing of processed) {
    seenThisYear.clear();

    // Classify chunks for this filing
    const classifications = await classifyRiskBatch(filing.chunks.map((c) => c.text));

    for (let i = 0; i < filing.chunks.length; i++) {
      const chunk = filing.chunks[i];
      const embedding = filing.embeddings[i];
      const cls = classifications[i];

      // Try to match to existing tracked risk by cosine similarity
      let matchedFingerprint: string | null = null;
      let bestSim = SIMILARITY_THRESHOLD;

      for (const [fp, risk] of tracked) {
        const sim = cosineSimilarity(embedding, risk.centroid);
        if (sim > bestSim) {
          bestSim = sim;
          matchedFingerprint = fp;
        }
      }

      if (matchedFingerprint) {
        const risk = tracked.get(matchedFingerprint)!;
        // Update centroid (running average)
        risk.centroid = risk.centroid.map((v, j) => (v + embedding[j]) / 2);
        risk.lastSeen = filing.filedAt;
        risk.evolution.push({
          year: filing.year,
          summary: cls?.summary ?? chunk.text.substring(0, 200),
          severity: cls?.severity ?? null,
          categories: cls?.categories ?? [],
        });
        if (cls) {
          risk.categories = [...new Set([...risk.categories, ...cls.categories])];
          risk.severity = Math.max(risk.severity ?? 0, cls.severity);
        }
        seenThisYear.add(matchedFingerprint);
      } else {
        // New risk
        const fp = chunkFingerprint(chunk.text);
        const finalFp = tracked.has(fp) ? `${fp}_${filing.year}` : fp;
        tracked.set(finalFp, {
          fingerprint: finalFp,
          firstSeen: filing.filedAt,
          lastSeen: filing.filedAt,
          centroid: embedding,
          categories: cls?.categories ?? [],
          severity: cls?.severity ?? null,
          evolution: [{
            year: filing.year,
            summary: cls?.summary ?? chunk.text.substring(0, 200),
            severity: cls?.severity ?? null,
            categories: cls?.categories ?? [],
          }],
        });
        seenThisYear.add(finalFp);
      }
    }
  }

  const lastYear = processed[processed.length - 1];
  const risks: RiskTimelineItem[] = [];

  for (const [fp, risk] of tracked) {
    const isActive = seenThisYear.has(fp);
    const hasEvolved = risk.evolution.length > 1 &&
      risk.evolution.some((e, i) => i > 0 && e.summary !== risk.evolution[i - 1].summary);

    risks.push({
      fingerprint: fp,
      firstSeen: risk.firstSeen,
      lastSeen: risk.lastSeen,
      status: isActive ? (hasEvolved ? 'evolved' : 'active') : 'removed',
      categories: risk.categories,
      severity: risk.severity,
      evolution: risk.evolution,
    });
  }

  // Persist to DB
  for (const risk of risks) {
    await query(
      `INSERT INTO risk_timelines
         (cik, chunk_fingerprint, first_seen, last_seen, status, categories, severity, evolution, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CURRENT_TIMESTAMP)
       ON CONFLICT (cik, chunk_fingerprint) DO UPDATE SET
         last_seen = EXCLUDED.last_seen,
         status = EXCLUDED.status,
         categories = EXCLUDED.categories,
         severity = EXCLUDED.severity,
         evolution = EXCLUDED.evolution,
         updated_at = CURRENT_TIMESTAMP`,
      [
        cik,
        risk.fingerprint,
        risk.firstSeen,
        risk.lastSeen,
        risk.status,
        risk.categories,
        risk.severity,
        JSON.stringify(risk.evolution),
      ]
    );
  }

  return {
    cik,
    ticker: company.ticker,
    name: company.name,
    risks: risks.sort((a, b) => (b.severity ?? 0) - (a.severity ?? 0)),
  };
}
