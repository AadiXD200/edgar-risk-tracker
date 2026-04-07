import type { Chunk } from '../../types/index.js';

/**
 * Split text into chunks based on headings/subheadings
 */
export function chunkByHeadings(text: string): Chunk[] {
  const chunks: Chunk[] = [];
  const lines = text.split('\n');

  let currentChunk: { title: string; lines: string[]; startIndex: number } | null = null;
  let currentIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Detect potential heading (short line, possibly bold markers, or all caps)
    const isHeading = detectHeading(trimmed, i, lines);

    if (isHeading && currentChunk) {
      // Save current chunk
      const chunkText = currentChunk.lines.join('\n').trim();
      if (chunkText.length > 50) {
        chunks.push({
          title: currentChunk.title,
          text: chunkText,
          startIndex: currentChunk.startIndex,
          endIndex: currentIndex,
        });
      }

      // Start new chunk
      currentChunk = {
        title: trimmed.substring(0, 200), // Limit title length
        lines: [trimmed],
        startIndex: currentIndex,
      };
    } else if (isHeading && !currentChunk) {
      // First heading found
      currentChunk = {
        title: trimmed.substring(0, 200),
        lines: [trimmed],
        startIndex: currentIndex,
      };
    } else if (currentChunk) {
      // Add to current chunk
      currentChunk.lines.push(line);
    }

    currentIndex += line.length + 1; // +1 for newline
  }

  // Add final chunk
  if (currentChunk) {
    const chunkText = currentChunk.lines.join('\n').trim();
    if (chunkText.length > 50) {
      chunks.push({
        title: currentChunk.title,
        text: chunkText,
        startIndex: currentChunk.startIndex,
        endIndex: currentIndex,
      });
    }
  }

  // If no chunks found, create one large chunk
  if (chunks.length === 0) {
    chunks.push({
      title: 'Risk Factors',
      text: text.trim(),
      startIndex: 0,
      endIndex: text.length,
    });
  }

  return chunks;
}

/**
 * Detect if a line is likely a heading
 */
function detectHeading(
  line: string,
  index: number,
  allLines: string[]
): boolean {
  // Empty line is not a heading
  if (!line) {
    return false;
  }

  // Too long to be a heading (probably paragraph)
  if (line.length > 200) {
    return false;
  }

  // Check for common heading patterns
  const patterns = [
    /^[A-Z][A-Z\s]{5,}$/, // All caps (at least 6 chars)
    /^[A-Z][^.!?]{0,100}[:\-]$/, // Ends with colon or dash
    /^\d+[\.\)]\s+[A-Z]/, // Numbered list (1. Title or 1) Title)
    /^[IVX]+[\.\)]\s+[A-Z]/, // Roman numerals
    /^[A-Z][a-z]+(\s+[A-Z][a-z]+)*:?$/, // Title Case with optional colon
  ];

  for (const pattern of patterns) {
    if (pattern.test(line)) {
      // Additional check: next line should not be empty (heading usually followed by content)
      // or it should be followed by another short line (subheading)
      const nextLine = index < allLines.length - 1 ? allLines[index + 1].trim() : '';
      const prevLine = index > 0 ? allLines[index - 1].trim() : '';

      // Heading is often preceded or followed by empty line, or followed by content
      if (!nextLine || !prevLine || nextLine.length > 50) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Extract first sentence or first 200 chars as title guess
 */
export function guessChunkTitle(text: string): string {
  // Try to find first sentence
  const sentenceMatch = text.match(/^[^.!?]{1,200}[.!?]/);
  if (sentenceMatch) {
    return sentenceMatch[0].trim();
  }

  // Fallback: first 200 chars
  return text.substring(0, 200).trim();
}

/**
 * Extract excerpt (first 500 chars) from chunk
 */
export function getChunkExcerpt(text: string, maxLength: number = 500): string {
  if (text.length <= maxLength) {
    return text;
  }

  // Try to cut at sentence boundary
  const excerpt = text.substring(0, maxLength);
  const lastPeriod = excerpt.lastIndexOf('.');
  const lastExclamation = excerpt.lastIndexOf('!');
  const lastQuestion = excerpt.lastIndexOf('?');
  const lastSentenceEnd = Math.max(lastPeriod, lastExclamation, lastQuestion);

  if (lastSentenceEnd > maxLength * 0.7) {
    return text.substring(0, lastSentenceEnd + 1).trim();
  }

  return excerpt.trim() + '...';
}
