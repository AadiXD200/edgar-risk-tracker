import { secHttp } from './secHttp.js';
import { getCompanySubmissions } from './submissions.js';

/**
 * Resolve ticker symbol to CIK number via SEC API
 */
export async function resolveTickerToCIK(ticker: string): Promise<string> {
  const upperTicker = ticker.toUpperCase().trim();

  // SEC company tickers endpoint
  // This endpoint returns a mapping of tickers to CIKs
  const url = `https://www.sec.gov/files/company_tickers.json`;

  try {
    const data = await secHttp.getJson<Record<string, { cik_str: number; ticker: string; title: string }>>(url);

    // Find the ticker in the response
    for (const entry of Object.values(data)) {
      if (entry.ticker === upperTicker) {
        // CIK must be zero-padded to 10 digits
        return String(entry.cik_str).padStart(10, '0');
      }
    }

    throw new Error(`Ticker ${ticker} not found in SEC database`);
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) {
      throw error;
    }
    throw new Error(`Failed to resolve ticker ${ticker} to CIK: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Resolve CIK to company information
 * If CIK is already provided, validate it and optionally fetch company name
 */
export async function resolveCIK(cikOrTicker: string): Promise<{ cik: string; ticker: string | null; name: string | null }> {
  // Check if it's already a CIK (10 digits, possibly with leading zeros)
  const cikMatch = cikOrTicker.match(/^0*(\d{1,10})$/);
  
  if (cikMatch) {
    const cik = cikMatch[1].padStart(10, '0');
    
    // Try to get company info from submissions endpoint
    try {
      const submissions = await getCompanySubmissions(cik);
      return {
        cik,
        ticker: submissions.tickers?.[0] || null,
        name: submissions.name || null,
      };
    } catch {
      // If we can't fetch, just return the CIK
      return {
        cik,
        ticker: null,
        name: null,
      };
    }
  }

  // Otherwise, treat as ticker
  const cik = await resolveTickerToCIK(cikOrTicker);
  const submissions = await getCompanySubmissions(cik);
  
  return {
    cik,
    ticker: submissions.tickers?.[0] || cikOrTicker.toUpperCase(),
    name: submissions.name || null,
  };
}
