import { pipeline, Pipeline } from '@xenova/transformers';

const MODEL = 'Xenova/all-MiniLM-L6-v2';
const EMBEDDING_DIM = 384;

let _pipeline: Pipeline | null = null;

async function getPipeline(): Promise<Pipeline> {
  if (!_pipeline) {
    // Lazy-load — downloads model on first call (~22MB, cached after)
    _pipeline = await pipeline('feature-extraction', MODEL);
  }
  return _pipeline;
}

/**
 * Generate a 384-dim embedding for a single text string.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const pipe = await getPipeline();
  const output = await pipe(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data as Float32Array);
}

/**
 * Generate embeddings for multiple texts in one pass.
 * More efficient than calling generateEmbedding() in a loop.
 */
export async function generateBatchEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const pipe = await getPipeline();
  const results: number[][] = [];
  // @xenova/transformers processes one at a time but reuses the loaded model
  for (const text of texts) {
    const output = await pipe(text, { pooling: 'mean', normalize: true });
    results.push(Array.from(output.data as Float32Array));
  }
  return results;
}

/**
 * Cosine similarity between two embedding vectors.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('Embedding dimension mismatch');
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export { EMBEDDING_DIM };
