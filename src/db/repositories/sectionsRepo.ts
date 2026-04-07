import { query } from '../index.js';
import type { FilingSection, Chunk } from '../../types/index.js';

/**
 * Create or update a filing section
 */
export async function upsertFilingSection(
  filingId: string,
  section: string,
  rawHtml: string | null,
  rawText: string,
  cleanText: string,
  chunks: Chunk[] | null = null
): Promise<FilingSection> {
  const result = await query<FilingSection>(
    `INSERT INTO filing_sections (filing_id, section, raw_html, raw_text, clean_text, chunks_json)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (filing_id, section)
     DO UPDATE SET
       raw_html = EXCLUDED.raw_html,
       raw_text = EXCLUDED.raw_text,
       clean_text = EXCLUDED.clean_text,
       chunks_json = EXCLUDED.chunks_json
     RETURNING *`,
    [filingId, section, rawHtml, rawText, cleanText, chunks ? JSON.stringify(chunks) : null]
  );

  const row = result.rows[0];
  return {
    ...row,
    chunksJson: row.chunks_json ? (row.chunks_json as unknown as Chunk[]) : null,
  };
}

/**
 * Get filing section by filing ID and section name
 */
export async function getFilingSection(
  filingId: string,
  section: string
): Promise<FilingSection | null> {
  const result = await query<FilingSection>(
    'SELECT * FROM filing_sections WHERE filing_id = $1 AND section = $2',
    [filingId, section]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    ...row,
    chunksJson: row.chunks_json ? (row.chunks_json as unknown as Chunk[]) : null,
  };
}

/**
 * Get all sections for a filing
 */
export async function getFilingSections(filingId: string): Promise<FilingSection[]> {
  const result = await query<FilingSection>(
    'SELECT * FROM filing_sections WHERE filing_id = $1',
    [filingId]
  );

  return result.rows.map((row) => ({
    ...row,
    chunksJson: row.chunks_json ? (row.chunks_json as unknown as Chunk[]) : null,
  }));
}
