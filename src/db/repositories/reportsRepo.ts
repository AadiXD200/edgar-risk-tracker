import { query } from '../index.js';
import type { Report, RiskDiffReport } from '../../types/index.js';

/**
 * Create a report
 */
export async function createReport(
  cik: string,
  latestFilingId: string,
  priorFilingId: string,
  type: string,
  payload: RiskDiffReport
): Promise<Report> {
  const result = await query<Report>(
    `INSERT INTO reports (cik, latest_filing_id, prior_filing_id, type, payload, updated_at)
     VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
     RETURNING *`,
    [cik, latestFilingId, priorFilingId, type, JSON.stringify(payload)]
  );

  const row = result.rows[0];
  return {
    ...row,
    payload: row.payload as unknown as RiskDiffReport,
  };
}

/**
 * Get report by ID
 */
export async function getReportById(id: string): Promise<Report | null> {
  const result = await query<Report>(
    'SELECT * FROM reports WHERE id = $1',
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    ...row,
    payload: row.payload as unknown as RiskDiffReport,
  };
}

/**
 * Get latest report for a company
 */
export async function getLatestReport(
  cik: string,
  type: string = 'RISK_DIFF'
): Promise<Report | null> {
  const result = await query<Report>(
    `SELECT * FROM reports 
     WHERE cik = $1 AND type = $2
     ORDER BY created_at DESC
     LIMIT 1`,
    [cik, type]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    ...row,
    payload: row.payload as unknown as RiskDiffReport,
  };
}

/**
 * List recent reports (for discovery/demo)
 */
export async function listReports(limit: number = 20, offset: number = 0): Promise<Report[]> {
  const result = await query<Report>(
    `SELECT * FROM reports ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return result.rows.map((row) => ({
    ...row,
    payload: row.payload as unknown as RiskDiffReport,
  }));
}

/**
 * Check if report exists for given filing pair
 */
export async function getReportByFilings(
  latestFilingId: string,
  priorFilingId: string
): Promise<Report | null> {
  const result = await query<Report>(
    `SELECT * FROM reports 
     WHERE latest_filing_id = $1 AND prior_filing_id = $2
     LIMIT 1`,
    [latestFilingId, priorFilingId]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    ...row,
    payload: row.payload as unknown as RiskDiffReport,
  };
}
