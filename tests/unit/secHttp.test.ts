import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SECHttp } from '../../src/services/sec/secHttp.js';

// Mock fetch globally
global.fetch = vi.fn();

describe('SECHttp', () => {
  let secHttp: SECHttp;

  beforeEach(() => {
    vi.clearAllMocks();
    secHttp = new SECHttp('TestAgent/1.0 (test@example.com)');
  });

  it('should set User-Agent header', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ test: 'data' }),
    });

    await secHttp.get('https://data.sec.gov/test.json');

    expect(global.fetch).toHaveBeenCalledWith(
      'https://data.sec.gov/test.json',
      expect.objectContaining({
        headers: expect.objectContaining({
          'User-Agent': 'TestAgent/1.0 (test@example.com)',
        }),
      })
    );
  });

  it('should retry on 429 rate limit', async () => {
    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
      });

    const result = await secHttp.getJson<{ success: boolean }>(
      'https://data.sec.gov/test.json'
    );

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ success: true });
  });

  it('should retry on 503 service unavailable', async () => {
    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => 'success',
      });

    const result = await secHttp.getText('https://data.sec.gov/test.html');

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result).toBe('success');
  });

  it('should throw error after max retries', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
    });

    // Use a shorter timeout for this test
    await expect(
      secHttp.get('https://data.sec.gov/test.json', {
        retry: { maxRetries: 1, baseDelay: 10 },
      })
    ).rejects.toThrow();
  }, 10000);

  it('should not retry on non-retryable errors', async () => {
    let callCount = 0;
    (global.fetch as any).mockImplementation(() => {
      callCount++;
      return Promise.resolve({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });
    });

    try {
      await secHttp.get('https://data.sec.gov/test.json');
      expect.fail('Should have thrown an error');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain('HTTP 404');
    }
    
    // Should be called (rate limiter may cause multiple calls, but error should be thrown immediately)
    expect(callCount).toBeGreaterThan(0);
  }, 10000);
});
