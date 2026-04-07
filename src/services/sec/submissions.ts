import { secHttp } from './secHttp.js';
import type { SECSubmission, SECFiling } from '../../types/index.js';

/**
 * Get company submissions from SEC API
 */
export async function getCompanySubmissions(cik: string): Promise<SECSubmission> {
  // CIK must be zero-padded to 10 digits
  const paddedCIK = cik.padStart(10, '0');
  const url = `https://data.sec.gov/submissions/CIK${paddedCIK}.json`;

  const data = await secHttp.getJson<SECSubmission>(url);
  return data;
}

/**
 * Find the latest 10-K filing
 */
export function findLatest10K(filings: SECFiling[]): SECFiling | null {
  const tenKs = filings.filter(
    (f) => f.form.toUpperCase() === '10-K'
  );

  if (tenKs.length === 0) {
    return null;
  }

  // Sort by filing date (most recent first)
  tenKs.sort((a, b) => {
    const dateA = new Date(a.filingDate).getTime();
    const dateB = new Date(b.filingDate).getTime();
    return dateB - dateA;
  });

  return tenKs[0];
}

/**
 * Find the prior year 10-K filing (before the latest one)
 */
export function findPrior10K(filings: SECFiling[], latest10K: SECFiling): SECFiling | null {
  const latestDate = new Date(latest10K.filingDate);
  const latestYear = latestDate.getFullYear();

  const priorYear10Ks = filings.filter((f) => {
    if (f.form.toUpperCase() !== '10-K') {
      return false;
    }
    const filingDate = new Date(f.filingDate);
    const filingYear = filingDate.getFullYear();
    // Find 10-Ks from the year before the latest
    return filingYear < latestYear;
  });

  if (priorYear10Ks.length === 0) {
    return null;
  }

  // Sort by filing date (most recent first) and return the most recent prior year
  priorYear10Ks.sort((a, b) => {
    const dateA = new Date(a.filingDate).getTime();
    const dateB = new Date(b.filingDate).getTime();
    return dateB - dateA;
  });

  return priorYear10Ks[0];
}

/**
 * Get latest and prior 10-K filings for a company
 */
export async function get10KFilings(cik: string): Promise<{
  latest: SECFiling | null;
  prior: SECFiling | null;
}> {
  const submissions = await getCompanySubmissions(cik);
  const filings = submissions.filings?.recent;
  
  // Ensure filings is an array
  if (!filings || !Array.isArray(filings)) {
    return { latest: null, prior: null };
  }

  const latest = findLatest10K(filings);
  if (!latest) {
    return { latest: null, prior: null };
  }

  const prior = findPrior10K(filings, latest);

  return { latest, prior };
}

/**
 * Extract accession number without dashes
 */
export function getAccessionNoDashes(accessionNumber: string[]): string {
  // Accession number is typically in format "0000320193-24-000012"
  // We need "000032019324000012" (remove dashes)
  return accessionNumber.join('').replace(/-/g, '');
}
