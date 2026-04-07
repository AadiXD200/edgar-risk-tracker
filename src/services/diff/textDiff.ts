import { diff_match_patch } from 'diff-match-patch';

const dmp = new diff_match_patch();

export interface TextDiffResult {
  diffHtml: string;
  changes: Array<{
    type: 'insert' | 'delete' | 'equal';
    text: string;
  }>;
}

/**
 * Compute diff between two texts and return HTML with markup
 */
export function computeTextDiff(before: string, after: string): TextDiffResult {
  // Compute diffs
  const diffs = dmp.diff_main(before, after);
  dmp.diff_cleanupSemantic(diffs);

  // Convert to HTML
  const diffHtml = diffs
    .map(([operation, text]) => {
      const escaped = escapeHtml(text);
      switch (operation) {
        case -1: // Deletion
          return `<del>${escaped}</del>`;
        case 1: // Insertion
          return `<ins>${escaped}</ins>`;
        default: // Equal
          return escaped;
      }
    })
    .join('');

  // Also return structured changes
  const changes = diffs.map(([operation, text]) => {
    let type: 'insert' | 'delete' | 'equal';
    switch (operation) {
      case -1:
        type = 'delete';
        break;
      case 1:
        type = 'insert';
        break;
      default:
        type = 'equal';
    }
    return { type, text };
  });

  return { diffHtml, changes };
}

/**
 * Generate a snippet of the diff focusing on changes
 */
export function generateDiffSnippet(
  before: string,
  after: string,
  maxLength: number = 1000
): string {
  const dmpLocal = new diff_match_patch();
  const diffs = dmpLocal.diff_main(before, after);
  dmpLocal.diff_cleanupSemantic(diffs);

  // Find the first significant change
  let snippet = '';
  let changeFound = false;

  for (const [operation, text] of diffs) {
    if (snippet.length >= maxLength) {
      break;
    }

    if (operation === -1 || operation === 1) {
      changeFound = true;
    }

    if (changeFound || operation !== 0) {
      const escaped = escapeHtml(text);
      if (operation === -1) {
        snippet += `<del>${escaped}</del>`;
      } else if (operation === 1) {
        snippet += `<ins>${escaped}</ins>`;
      } else {
        snippet += escaped;
      }
    } else {
      // Before first change, include some context
      if (text.length <= 200) {
        snippet += escapeHtml(text);
      } else {
        snippet += escapeHtml(text.substring(text.length - 200));
      }
    }
  }

  // Truncate safely — don't cut inside an open HTML tag
  if (snippet.length > maxLength) {
    let cutAt = maxLength;
    // Walk back until we're not inside a tag
    const openTag = snippet.lastIndexOf('<', cutAt);
    const closeTag = snippet.lastIndexOf('>', cutAt);
    if (openTag > closeTag) {
      cutAt = openTag;
    }
    snippet = snippet.substring(0, cutAt) + '...';
  }

  return snippet;
}

/**
 * Escape HTML special characters
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Check if two texts are significantly different
 */
export function isSignificantlyDifferent(
  before: string,
  after: string,
  threshold: number = 0.1
): boolean {
  const dmpLocal = new diff_match_patch();
  const diffs = dmpLocal.diff_main(before, after);
  dmpLocal.diff_cleanupSemantic(diffs);

  let changesLength = 0;
  let totalLength = Math.max(before.length, after.length);

  for (const [operation, text] of diffs) {
    if (operation !== 0) {
      changesLength += text.length;
    }
  }

  const changeRatio = changesLength / totalLength;
  return changeRatio >= threshold;
}
