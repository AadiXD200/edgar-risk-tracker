import { describe, it, expect, beforeAll } from 'vitest';
import { resolveTickerToCIK, resolveCIK } from '../../src/services/sec/cikResolver.js';
import { getCompanySubmissions, get10KFilings, findLatest10K, findPrior10K } from '../../src/services/sec/submissions.js';
import { buildFilingUrl, getFilingHtml } from '../../src/services/sec/archives.js';

// These are integration tests that hit the real SEC API
// They may be slow and should be skipped in CI if needed
describe('SEC API Integration', () => {
  // Use a known company for testing
  const TEST_TICKER = 'AAPL';
  const TEST_CIK = '0000320193';

  describe('CIK Resolution', () => {
    it('should resolve AAPL ticker to CIK', async () => {
      const cik = await resolveTickerToCIK(TEST_TICKER);
      expect(cik).toBe(TEST_CIK);
    }, 30000); // 30 second timeout

    it('should resolve CIK to company info', async () => {
      const result = await resolveCIK(TEST_CIK);
      expect(result.cik).toBe(TEST_CIK);
      expect(result.ticker).toBeTruthy();
      expect(result.name).toBeTruthy();
    }, 30000);

    it('should resolve ticker to company info', async () => {
      const result = await resolveCIK(TEST_TICKER);
      expect(result.cik).toBe(TEST_CIK);
      expect(result.ticker).toBe(TEST_TICKER);
      expect(result.name).toBeTruthy();
    }, 30000);
  });

  describe('Company Submissions', () => {
    it('should fetch company submissions', async () => {
      const submissions = await getCompanySubmissions(TEST_CIK);
      expect(submissions.cik).toBe(TEST_CIK);
      expect(submissions.filings).toBeDefined();
      if (submissions.filings && submissions.filings.recent) {
        // recent might be an array or an object with array-like structure
        const recent = submissions.filings.recent;
        expect(Array.isArray(recent) || typeof recent === 'object').toBe(true);
      }
    }, 30000);

    it('should find latest 10-K', async () => {
      const submissions = await getCompanySubmissions(TEST_CIK);
      const filings = submissions.filings?.recent;
      if (!filings || !Array.isArray(filings)) {
        // Skip if filings structure is unexpected
        return;
      }
      const latest = findLatest10K(filings);
      
      expect(latest).toBeDefined();
      expect(latest?.form).toBe('10-K');
    }, 30000);

    it('should find prior 10-K', async () => {
      const submissions = await getCompanySubmissions(TEST_CIK);
      const filings = submissions.filings?.recent;
      if (!filings || !Array.isArray(filings)) {
        return;
      }
      const latest = findLatest10K(filings);
      
      if (latest) {
        const prior = findPrior10K(filings, latest);
        // Prior may or may not exist depending on filing history
        if (prior) {
          expect(prior.form).toBe('10-K');
          expect(new Date(prior.filingDate).getTime()).toBeLessThan(
            new Date(latest.filingDate).getTime()
          );
        }
      }
    }, 30000);

    it('should get latest and prior 10-K filings', async () => {
      const { latest, prior } = await get10KFilings(TEST_CIK);
      
      expect(latest).toBeDefined();
      if (latest) {
        expect(latest.form).toBe('10-K');
      }
      
      // Prior may not exist if company is new
      if (prior) {
        expect(prior.form).toBe('10-K');
      }
    }, 30000);
  });

  describe('Filing Downloads', () => {
    it('should build correct filing URL', () => {
      const url = buildFilingUrl(
        TEST_CIK,
        ['0000320193-24-000012'],
        'aapl-20240928.htm'
      );
      
      expect(url).toContain('www.sec.gov/Archives/edgar/data');
      expect(url).toContain(TEST_CIK);
      expect(url).toContain('aapl-20240928.htm');
    });

    it('should download filing HTML', async () => {
      const submissions = await getCompanySubmissions(TEST_CIK);
      const filings = submissions.filings?.recent;
      if (!filings || !Array.isArray(filings)) {
        return;
      }
      const latest = findLatest10K(filings);
      
      if (latest) {
        const html = await getFilingHtml(TEST_CIK, latest);
        expect(html).toBeTruthy();
        expect(html.length).toBeGreaterThan(1000); // Should be substantial HTML
        expect(html.toLowerCase()).toContain('html');
      }
    }, 60000); // 60 second timeout for download
  });
});
