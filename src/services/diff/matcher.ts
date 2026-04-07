import type { Chunk } from '../../types/index.js';
import { cosineSimilarity } from '../embeddings/embeddingService.js';

export interface MatchedChunk {
  before: Chunk;
  after: Chunk;
  similarity: number;
}

export interface UnmatchedChunk {
  chunk: Chunk;
  type: 'new' | 'removed';
}

/**
 * Match chunks between two versions using similarity scoring
 */
export function matchChunks(
  beforeChunks: Chunk[],
  afterChunks: Chunk[]
): {
  matched: MatchedChunk[];
  unmatched: UnmatchedChunk[];
} {
  const matched: MatchedChunk[] = [];
  const unmatched: UnmatchedChunk[] = [];
  const usedAfter = new Set<number>();

  // For each before chunk, find best match in after chunks
  for (const beforeChunk of beforeChunks) {
    let bestMatch: { chunk: Chunk; similarity: number; index: number } | null = null;

    for (let i = 0; i < afterChunks.length; i++) {
      if (usedAfter.has(i)) {
        continue;
      }

      const afterChunk = afterChunks[i];
      const similarity = computeSimilarity(beforeChunk, afterChunk);

      if (!bestMatch || similarity > bestMatch.similarity) {
        bestMatch = { chunk: afterChunk, similarity, index: i };
      }
    }

    // If we found a good match (similarity > threshold), pair them
    const SIMILARITY_THRESHOLD = 0.3; // Adjustable threshold

    if (bestMatch && bestMatch.similarity >= SIMILARITY_THRESHOLD) {
      matched.push({
        before: beforeChunk,
        after: bestMatch.chunk,
        similarity: bestMatch.similarity,
      });
      usedAfter.add(bestMatch.index);
    } else {
      // No good match found - this chunk was removed
      unmatched.push({
        chunk: beforeChunk,
        type: 'removed',
      });
    }
  }

  // Any after chunks not matched are new
  for (let i = 0; i < afterChunks.length; i++) {
    if (!usedAfter.has(i)) {
      unmatched.push({
        chunk: afterChunks[i],
        type: 'new',
      });
    }
  }

  return { matched, unmatched };
}

/**
 * Semantic chunk matching using pre-computed embeddings.
 * Preferred over matchChunks() when embeddings are available —
 * catches semantically equivalent risks with different wording.
 */
export function matchChunksBySimilarity(
  beforeChunks: Chunk[],
  afterChunks: Chunk[],
  beforeEmbeddings: number[][],
  afterEmbeddings: number[][],
  threshold = 0.70
): { matched: MatchedChunk[]; unmatched: UnmatchedChunk[] } {
  const matched: MatchedChunk[] = [];
  const unmatched: UnmatchedChunk[] = [];
  const usedAfter = new Set<number>();

  for (let bi = 0; bi < beforeChunks.length; bi++) {
    let bestSim = threshold;
    let bestIdx = -1;

    for (let ai = 0; ai < afterChunks.length; ai++) {
      if (usedAfter.has(ai)) continue;
      const sim = cosineSimilarity(beforeEmbeddings[bi], afterEmbeddings[ai]);
      if (sim > bestSim) {
        bestSim = sim;
        bestIdx = ai;
      }
    }

    if (bestIdx >= 0) {
      matched.push({ before: beforeChunks[bi], after: afterChunks[bestIdx], similarity: bestSim });
      usedAfter.add(bestIdx);
    } else {
      unmatched.push({ chunk: beforeChunks[bi], type: 'removed' });
    }
  }

  for (let ai = 0; ai < afterChunks.length; ai++) {
    if (!usedAfter.has(ai)) {
      unmatched.push({ chunk: afterChunks[ai], type: 'new' });
    }
  }

  return { matched, unmatched };
}

/**
 * Compute similarity between two chunks
 * Uses combination of title similarity and text similarity
 */
function computeSimilarity(chunk1: Chunk, chunk2: Chunk): number {
  // Title similarity (weighted 40%)
  const titleSim = stringSimilarity(chunk1.title, chunk2.title);
  
  // First sentence similarity (weighted 30%)
  const firstSentence1 = getFirstSentence(chunk1.text);
  const firstSentence2 = getFirstSentence(chunk2.text);
  const sentenceSim = stringSimilarity(firstSentence1, firstSentence2);
  
  // Overall text similarity (weighted 30%)
  const textSim = stringSimilarity(chunk1.text, chunk2.text);

  return titleSim * 0.4 + sentenceSim * 0.3 + textSim * 0.3;
}

/**
 * Compute string similarity using Levenshtein distance
 * Returns a value between 0 and 1
 */
const MAX_LEVENSHTEIN_INPUT = 500;

function stringSimilarity(str1: string, str2: string): number {
  if (str1 === str2) {
    return 1.0;
  }

  if (str1.length === 0 || str2.length === 0) {
    return 0.0;
  }

  // Normalize and cap length to keep Levenshtein O(n²) manageable
  const s1 = str1.toLowerCase().trim().substring(0, MAX_LEVENSHTEIN_INPUT);
  const s2 = str2.toLowerCase().trim().substring(0, MAX_LEVENSHTEIN_INPUT);

  // Use Levenshtein distance
  const distance = levenshteinDistance(s1, s2);
  const maxLength = Math.max(s1.length, s2.length);

  return 1 - distance / maxLength;
}

/**
 * Calculate Levenshtein distance between two strings
 */
function levenshteinDistance(str1: string, str2: string): number {
  const m = str1.length;
  const n = str2.length;
  const dp: number[][] = [];

  // Initialize DP table
  for (let i = 0; i <= m; i++) {
    dp[i] = [i];
  }
  for (let j = 0; j <= n; j++) {
    dp[0][j] = j;
  }

  // Fill DP table
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,     // deletion
          dp[i][j - 1] + 1,     // insertion
          dp[i - 1][j - 1] + 1  // substitution
        );
      }
    }
  }

  return dp[m][n];
}

/**
 * Extract first sentence from text
 */
function getFirstSentence(text: string): string {
  const match = text.match(/^[^.!?]{1,200}[.!?]/);
  if (match) {
    return match[0];
  }
  return text.substring(0, 200);
}
