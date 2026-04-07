import { query } from '../index.js';
import type { RiskClassification } from '../../services/intelligence/riskClassifier.js';

export interface StoredClassification extends RiskClassification {
  id: string;
  filingSectionId: string;
  chunkIndex: number;
  model: string;
  createdAt: Date;
}

export async function upsertClassification(
  filingSectionId: string,
  chunkIndex: number,
  classification: RiskClassification,
  model: string = 'gemini-2.0-flash'
): Promise<void> {
  await query(
    `INSERT INTO risk_classifications
       (filing_section_id, chunk_index, categories, severity, summary, named_entities, model)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (filing_section_id, chunk_index) DO UPDATE SET
       categories = EXCLUDED.categories,
       severity = EXCLUDED.severity,
       summary = EXCLUDED.summary,
       named_entities = EXCLUDED.named_entities,
       model = EXCLUDED.model`,
    [
      filingSectionId,
      chunkIndex,
      classification.categories,
      classification.severity,
      classification.summary,
      JSON.stringify(classification.namedEntities),
      model,
    ]
  );
}

export async function getClassificationsBySection(
  filingSectionId: string
): Promise<StoredClassification[]> {
  const result = await query<StoredClassification>(
    `SELECT * FROM risk_classifications WHERE filing_section_id = $1 ORDER BY chunk_index`,
    [filingSectionId]
  );
  return result.rows;
}
