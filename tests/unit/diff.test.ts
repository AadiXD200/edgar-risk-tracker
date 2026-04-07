import { describe, it, expect } from 'vitest';
import { matchChunks } from '../../src/services/diff/matcher.js';
import { computeTextDiff, isSignificantlyDifferent } from '../../src/services/diff/textDiff.js';
import { buildRiskDiffReport } from '../../src/services/diff/reportBuilder.js';
import type { Chunk } from '../../src/types/index.js';

describe('Chunk Matcher', () => {
  it('should match similar chunks', () => {
    const before: Chunk[] = [
      {
        title: 'Market Risk',
        text: 'We face risks from market volatility.',
        startIndex: 0,
        endIndex: 50,
      },
    ];

    const after: Chunk[] = [
      {
        title: 'Market Risk',
        text: 'We face risks from market volatility and economic downturns.',
        startIndex: 0,
        endIndex: 70,
      },
    ];

    const result = matchChunks(before, after);

    expect(result.matched.length).toBe(1);
    expect(result.unmatched.length).toBe(0);
  });

  it('should identify new chunks', () => {
    const before: Chunk[] = [
      {
        title: 'Market Risk',
        text: 'We face risks from market volatility.',
        startIndex: 0,
        endIndex: 50,
      },
    ];

    const after: Chunk[] = [
      {
        title: 'Market Risk',
        text: 'We face risks from market volatility.',
        startIndex: 0,
        endIndex: 50,
      },
      {
        title: 'Technology Risk',
        text: 'We face risks from rapid technology changes.',
        startIndex: 50,
        endIndex: 100,
      },
    ];

    const result = matchChunks(before, after);

    expect(result.matched.length).toBe(1);
    expect(result.unmatched.length).toBe(1);
    expect(result.unmatched[0].type).toBe('new');
  });

  it('should identify removed chunks', () => {
    const before: Chunk[] = [
      {
        title: 'Market Risk',
        text: 'We face risks from market volatility.',
        startIndex: 0,
        endIndex: 50,
      },
      {
        title: 'Technology Risk',
        text: 'We face risks from rapid technology changes.',
        startIndex: 50,
        endIndex: 100,
      },
    ];

    const after: Chunk[] = [
      {
        title: 'Market Risk',
        text: 'We face risks from market volatility.',
        startIndex: 0,
        endIndex: 50,
      },
    ];

    const result = matchChunks(before, after);

    expect(result.matched.length).toBe(1);
    expect(result.unmatched.length).toBe(1);
    expect(result.unmatched[0].type).toBe('removed');
  });
});

describe('Text Diff', () => {
  it('should compute diff between texts', () => {
    const before = 'We face market risks.';
    const after = 'We face significant market risks.';

    const result = computeTextDiff(before, after);

    expect(result.diffHtml).toContain('<ins>');
    expect(result.diffHtml).toContain('significant');
  });

  it('should detect significant differences', () => {
    const before = 'We face market risks.';
    const after = 'We face significant market risks and economic downturns.';

    expect(isSignificantlyDifferent(before, after, 0.1)).toBe(true);
  });

  it('should not flag minor differences', () => {
    const before = 'We face market risks.';
    const after = 'We face market risks.';

    expect(isSignificantlyDifferent(before, after, 0.1)).toBe(false);
  });
});

describe('Report Builder', () => {
  it('should build report with new, removed, and changed items', () => {
    const priorChunks: Chunk[] = [
      {
        title: 'Market Risk',
        text: 'We face risks from market volatility.',
        startIndex: 0,
        endIndex: 50,
      },
    ];

    const latestChunks: Chunk[] = [
      {
        title: 'Market Risk',
        text: 'We face significant risks from market volatility and economic downturns.',
        startIndex: 0,
        endIndex: 80,
      },
      {
        title: 'Technology Risk',
        text: 'We face risks from rapid technology changes.',
        startIndex: 80,
        endIndex: 130,
      },
    ];

    const report = buildRiskDiffReport({
      company: {
        cik: '0000320193',
        ticker: 'AAPL',
        name: 'Apple Inc.',
      },
      latestFiling: {
        form: '10-K',
        filedAt: '2024-10-31',
        accession: '0000320193-24-000012',
      },
      priorFiling: {
        form: '10-K',
        filedAt: '2023-10-27',
        accession: '0000320193-23-000010',
      },
      latestChunks,
      priorChunks,
    });

    expect(report.summary.changedCount).toBeGreaterThan(0);
    expect(report.summary.newCount).toBe(1);
    expect(report.newItems.length).toBe(1);
    expect(report.changedItems.length).toBeGreaterThan(0);
  });
});
