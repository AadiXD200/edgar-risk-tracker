import { secHttp } from './secHttp.js';
import type { SECFiling } from '../../types/index.js';
import { getAccessionNoDashes } from './submissions.js';

/**
 * Build EDGAR archive URL for a filing
 */
export function buildFilingUrl(
  cik: string,
  accessionNumber: string[],
  primaryDocument: string
): string {
  const paddedCIK = cik.padStart(10, '0');
  const accessionNoDashes = getAccessionNoDashes(accessionNumber);
  
  // EDGAR archive URL format:
  // https://www.sec.gov/Archives/edgar/data/{CIK}/{accession-no-dashes}/{primary-document}
  return `https://www.sec.gov/Archives/edgar/data/${paddedCIK}/${accessionNoDashes}/${primaryDocument}`;
}

/**
 * Download filing HTML from EDGAR archives
 */
export async function getFilingHtml(
  cik: string,
  filing: SECFiling
): Promise<string> {
  const url = buildFilingUrl(
    cik,
    filing.accessionNumber,
    filing.primaryDocument
  );

  const html = await secHttp.getText(url);
  return html;
}

/**
 * Download both latest and prior 10-K HTML
 */
export async function get10KHtmls(
  cik: string,
  latest: SECFiling,
  prior: SECFiling
): Promise<{
  latestHtml: string;
  priorHtml: string;
}> {
  // Download in parallel (rate limiter will handle concurrency)
  const [latestHtml, priorHtml] = await Promise.all([
    getFilingHtml(cik, latest),
    getFilingHtml(cik, prior),
  ]);

  return { latestHtml, priorHtml };
}
