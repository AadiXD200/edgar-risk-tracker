import { describe, it, expect } from 'vitest';
import { matchChunks } from '../../src/services/diff/matcher.js';
import type { Chunk } from '../../src/types/index.js';

const makeChunk = (title: string, text: string, i = 0): Chunk => ({
  title,
  text,
  startIndex: i,
  endIndex: i + text.length,
});

describe('matchChunks — edge cases', () => {
  it('handles empty before array', () => {
    const after = [makeChunk('Market Risk', 'New risk about market volatility.')];
    const { matched, unmatched } = matchChunks([], after);
    expect(matched).toHaveLength(0);
    expect(unmatched).toHaveLength(1);
    expect(unmatched[0].type).toBe('new');
  });

  it('handles empty after array', () => {
    const before = [makeChunk('Market Risk', 'Old risk about market volatility.')];
    const { matched, unmatched } = matchChunks(before, []);
    expect(matched).toHaveLength(0);
    expect(unmatched).toHaveLength(1);
    expect(unmatched[0].type).toBe('removed');
  });

  it('handles both empty arrays', () => {
    const { matched, unmatched } = matchChunks([], []);
    expect(matched).toHaveLength(0);
    expect(unmatched).toHaveLength(0);
  });

  it('does not double-match a single after chunk to multiple before chunks', () => {
    const before = [
      makeChunk('Market Risk', 'We face risks from market volatility.', 0),
      makeChunk('Market Risk', 'We face risks from market volatility.', 50),
    ];
    const after = [
      makeChunk('Market Risk', 'We face risks from market volatility.', 0),
    ];
    const { matched, unmatched } = matchChunks(before, after);
    expect(matched).toHaveLength(1);
    expect(unmatched).toHaveLength(1);
    expect(unmatched[0].type).toBe('removed');
  });

  it('does not match completely dissimilar chunks', () => {
    const before = [makeChunk('Market Risk', 'Risks from volatile financial markets and currency fluctuations may affect revenue.')];
    const after  = [makeChunk('Cybersecurity', 'Our systems may be vulnerable to unauthorized access, data breaches, and ransomware attacks.')];
    const { matched, unmatched } = matchChunks(before, after);
    // Low similarity — should not match
    expect(unmatched.some((u) => u.type === 'removed')).toBe(true);
    expect(unmatched.some((u) => u.type === 'new')).toBe(true);
  });

  it('correctly identifies all-new chunks when before is empty', () => {
    const after = [
      makeChunk('Risk A', 'We face risks from competition in our primary markets.', 0),
      makeChunk('Risk B', 'Regulatory changes may increase our compliance costs significantly.', 60),
      makeChunk('Risk C', 'Macroeconomic conditions could reduce consumer demand for our products.', 130),
    ];
    const { matched, unmatched } = matchChunks([], after);
    expect(matched).toHaveLength(0);
    expect(unmatched).toHaveLength(3);
    expect(unmatched.every((u) => u.type === 'new')).toBe(true);
  });

  it('caps Levenshtein input so large chunks do not hang', () => {
    // 2000-char chunks — would be ~4M ops without the cap
    const bigText = (prefix: string) =>
      prefix + ' risk about ' + 'x'.repeat(2000);
    const before = [makeChunk('Large', bigText('A'))];
    const after  = [makeChunk('Large', bigText('B'))];
    const start = Date.now();
    const { matched } = matchChunks(before, after);
    const elapsed = Date.now() - start;
    expect(matched).toHaveLength(1);
    expect(elapsed).toBeLessThan(500); // Should be fast with the cap
  });
});
