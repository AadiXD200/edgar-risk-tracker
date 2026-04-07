import { describe, it, expect } from 'vitest';
import { chunkByHeadings, guessChunkTitle, getChunkExcerpt } from '../../src/services/parsing/chunker.js';

describe('chunkByHeadings', () => {
  it('splits text into chunks at headings', () => {
    const text = [
      'MARKET RISK',
      'We face risks from volatile markets and economic downturns.',
      '',
      'TECHNOLOGY RISK',
      'Rapid changes in technology may impact our competitive position.',
    ].join('\n');

    const chunks = chunkByHeadings(text);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    const titles = chunks.map((c) => c.title);
    expect(titles.some((t) => /market risk/i.test(t))).toBe(true);
  });

  it('returns a single fallback chunk when no headings found', () => {
    const text =
      'This is a long block of risk text with no headings at all. ' +
      'It describes many potential risks including market conditions, competition, and regulation.';

    const chunks = chunkByHeadings(text);
    expect(chunks.length).toBe(1);
    expect(chunks[0].title).toBe('Risk Factors');
  });

  it('ignores chunks shorter than 50 chars', () => {
    const text = 'MARKET RISK\nShort.\n\nTECHNOLOGY RISK\nAnother short sentence.\n\nREGULATORY RISK\nWe face extensive regulatory requirements that may increase our costs and limit our operations in various jurisdictions around the world.';
    const chunks = chunkByHeadings(text);
    // Only the chunk with substantial content should survive
    chunks.forEach((c) => expect(c.text.length).toBeGreaterThan(50));
  });

  it('sets correct startIndex and endIndex', () => {
    const text = 'MARKET RISK\nWe face risks from volatile markets and global economic conditions that could materially affect our results.\n\nTECHNOLOGY RISK\nRapid changes in technology may render our products obsolete and impact our long-term competitive position.';
    const chunks = chunkByHeadings(text);
    for (const chunk of chunks) {
      expect(chunk.startIndex).toBeGreaterThanOrEqual(0);
      expect(chunk.endIndex).toBeGreaterThan(chunk.startIndex);
    }
  });
});

describe('guessChunkTitle', () => {
  it('returns first sentence when short enough', () => {
    const text = 'We may be unable to attract and retain key personnel. Our success depends on talented people.';
    const title = guessChunkTitle(text);
    expect(title).toContain('personnel');
  });

  it('falls back to first 200 chars when no sentence boundary', () => {
    const text = 'A'.repeat(300);
    const title = guessChunkTitle(text);
    expect(title.length).toBeLessThanOrEqual(200);
  });
});

describe('getChunkExcerpt', () => {
  it('returns full text if under maxLength', () => {
    const text = 'Short risk description.';
    expect(getChunkExcerpt(text)).toBe(text);
  });

  it('cuts at sentence boundary when possible', () => {
    const longText =
      'First sentence about market risk. ' +
      'Second sentence about competitive risks. ' +
      'Third sentence about regulatory issues. ' +
      'Fourth sentence about technology. ' +
      'Fifth sentence with more content. '.repeat(20);
    const excerpt = getChunkExcerpt(longText, 100);
    expect(excerpt.length).toBeLessThanOrEqual(110);
    expect(excerpt).not.toContain('...\n');
  });

  it('appends ellipsis when truncating mid-text', () => {
    const text = 'A'.repeat(600);
    const excerpt = getChunkExcerpt(text, 500);
    expect(excerpt.endsWith('...')).toBe(true);
  });
});
