import type {
  RiskDiffReport,
  RiskItem,
  ChangedRiskItem,
  Chunk,
} from '../../types/index.js';
import { matchChunks, matchChunksBySimilarity } from './matcher.js';
import { generateDiffSnippet, isSignificantlyDifferent } from './textDiff.js';
import { guessChunkTitle, getChunkExcerpt } from '../parsing/chunker.js';

export interface BuildReportInput {
  company: {
    cik: string;
    ticker: string | null;
    name: string | null;
  };
  latestFiling: {
    form: string;
    filedAt: string;
    accession: string;
  };
  priorFiling: {
    form: string;
    filedAt: string;
    accession: string;
  };
  latestChunks: Chunk[];
  priorChunks: Chunk[];
  latestEmbeddings?: number[][];
  priorEmbeddings?: number[][];
}

/**
 * Build a risk diff report from matched chunks
 */
export function buildRiskDiffReport(input: BuildReportInput): RiskDiffReport {
  // Use semantic matching when embeddings are provided, else fall back to Levenshtein
  const { matched, unmatched } =
    input.latestEmbeddings && input.priorEmbeddings
      ? matchChunksBySimilarity(
          input.priorChunks, input.latestChunks,
          input.priorEmbeddings, input.latestEmbeddings
        )
      : matchChunks(input.priorChunks, input.latestChunks);

  // Classify matched chunks as changed or unchanged
  const changedItems: ChangedRiskItem[] = [];
  
  for (const match of matched) {
    // Check if significantly different
    if (isSignificantlyDifferent(match.before.text, match.after.text, 0.05)) {
      const title = guessChunkTitle(match.after.text);
      const diffSnippet = generateDiffSnippet(match.before.text, match.after.text, 500);
      
      changedItems.push({
        titleGuess: title,
        excerpt: getChunkExcerpt(match.after.text),
        beforeExcerpt: getChunkExcerpt(match.before.text),
        afterExcerpt: getChunkExcerpt(match.after.text),
        diffSnippet,
        sourceRef: {
          chunkIndex: input.latestChunks.indexOf(match.after),
          filingId: input.latestFiling.accession,
        },
      });
    }
  }

  // Build new items
  const newItems: RiskItem[] = unmatched
    .filter((u) => u.type === 'new')
    .map((u, index) => ({
      titleGuess: guessChunkTitle(u.chunk.text),
      excerpt: getChunkExcerpt(u.chunk.text),
      sourceRef: {
        chunkIndex: input.latestChunks.indexOf(u.chunk),
        filingId: input.latestFiling.accession,
      },
    }));

  // Build removed items
  const removedItems: RiskItem[] = unmatched
    .filter((u) => u.type === 'removed')
    .map((u, index) => ({
      titleGuess: guessChunkTitle(u.chunk.text),
      excerpt: getChunkExcerpt(u.chunk.text),
      sourceRef: {
        chunkIndex: input.priorChunks.indexOf(u.chunk),
        filingId: input.priorFiling.accession,
      },
    }));

  return {
    company: input.company,
    filings: {
      latest: input.latestFiling,
      prior: input.priorFiling,
    },
    summary: {
      newCount: newItems.length,
      removedCount: removedItems.length,
      changedCount: changedItems.length,
    },
    newItems,
    removedItems,
    changedItems,
  };
}
