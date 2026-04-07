import { query } from '../index.js';
import type { Job } from '../../types/index.js';

/**
 * Create a job
 */
export async function createJob(
  type: string,
  payload: Record<string, unknown>
): Promise<Job> {
  const result = await query<Job>(
    `INSERT INTO jobs (type, status, payload, updated_at)
     VALUES ($1, 'queued', $2, CURRENT_TIMESTAMP)
     RETURNING *`,
    [type, JSON.stringify(payload)]
  );

  const row = result.rows[0];
  return {
    ...row,
    payload: row.payload as unknown as Record<string, unknown>,
  };
}

/**
 * Get job by ID
 */
export async function getJobById(id: string): Promise<Job | null> {
  const result = await query<Job>(
    'SELECT * FROM jobs WHERE id = $1',
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    ...row,
    payload: row.payload as unknown as Record<string, unknown>,
  };
}

/**
 * Set report_id on a completed job's payload
 */
export async function setJobReportId(id: string, reportId: string): Promise<void> {
  await query(
    `UPDATE jobs
     SET payload = payload || jsonb_build_object('reportId', $1::text),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2`,
    [reportId, id]
  );
}

/**
 * Update job status
 */
export async function updateJobStatus(
  id: string,
  status: 'queued' | 'running' | 'done' | 'failed',
  error: string | null = null
): Promise<Job> {
  const result = await query<Job>(
    `UPDATE jobs 
     SET status = $1, error = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $3
     RETURNING *`,
    [status, error, id]
  );

  const row = result.rows[0];
  return {
    ...row,
    payload: row.payload as unknown as Record<string, unknown>,
  };
}
