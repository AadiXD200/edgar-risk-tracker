import { query } from '../index.js';
import type { Filing } from '../../types/index.js';

/**
 * Create a filing record
 */
export async function createFiling(
  cik: string,
  formType: string,
  filedAt: Date,
  accession: string,
  primaryDoc: string,
  secUrl: string
): Promise<Filing> {
  const result = await query<Filing>(
    `INSERT INTO filings (cik, form_type, filed_at, accession, primary_doc, sec_url)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (accession) 
     DO UPDATE SET 
       cik = EXCLUDED.cik,
       form_type = EXCLUDED.form_type,
       filed_at = EXCLUDED.filed_at,
       primary_doc = EXCLUDED.primary_doc,
       sec_url = EXCLUDED.sec_url
     RETURNING *`,
    [cik, formType, filedAt, accession, primaryDoc, secUrl]
  );

  return result.rows[0];
}

/**
 * Get filing by ID
 */
export async function getFilingById(id: string): Promise<Filing | null> {
  const result = await query<Filing>(
    'SELECT * FROM filings WHERE id = $1',
    [id]
  );

  return result.rows[0] || null;
}

/**
 * Get filing by accession number
 */
export async function getFilingByAccession(accession: string): Promise<Filing | null> {
  const result = await query<Filing>(
    'SELECT * FROM filings WHERE accession = $1',
    [accession]
  );

  return result.rows[0] || null;
}

/**
 * Get latest 10-K filing for a company
 */
export async function getLatest10K(cik: string): Promise<Filing | null> {
  const result = await query<Filing>(
    `SELECT * FROM filings 
     WHERE cik = $1 AND form_type = '10-K'
     ORDER BY filed_at DESC
     LIMIT 1`,
    [cik]
  );

  return result.rows[0] || null;
}

/**
 * Get prior 10-K filing for a company (before the latest)
 */
export async function getPrior10K(cik: string, latestFilingDate: Date): Promise<Filing | null> {
  const result = await query<Filing>(
    `SELECT * FROM filings 
     WHERE cik = $1 AND form_type = '10-K' AND filed_at < $2
     ORDER BY filed_at DESC
     LIMIT 1`,
    [cik, latestFilingDate]
  );

  return result.rows[0] || null;
}
