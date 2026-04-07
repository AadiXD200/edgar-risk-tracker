import { query } from '../index.js';
import type { Company } from '../../types/index.js';

/**
 * Upsert a company
 */
export async function upsertCompany(
  cik: string,
  ticker: string | null,
  name: string | null
): Promise<Company> {
  const result = await query<Company>(
    `INSERT INTO companies (cik, ticker, name, updated_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     ON CONFLICT (cik) 
     DO UPDATE SET 
       ticker = EXCLUDED.ticker,
       name = EXCLUDED.name,
       updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [cik, ticker, name]
  );

  return result.rows[0];
}

/**
 * Get company by CIK
 */
export async function getCompanyByCIK(cik: string): Promise<Company | null> {
  const result = await query<Company>(
    'SELECT * FROM companies WHERE cik = $1',
    [cik]
  );

  return result.rows[0] || null;
}

/**
 * Get company by ticker
 */
export async function getCompanyByTicker(ticker: string): Promise<Company | null> {
  const result = await query<Company>(
    'SELECT * FROM companies WHERE ticker = $1',
    [ticker.toUpperCase()]
  );

  return result.rows[0] || null;
}
