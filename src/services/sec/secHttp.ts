import { getEnv } from '../../config/env.js';
import pLimit from 'p-limit';
import Bottleneck from 'bottleneck';

// Rate limiter for SEC API (requests per second)
let rateLimiter: Bottleneck;
let concurrencyLimiter: ReturnType<typeof pLimit>;

function getRateLimiter() {
  if (!rateLimiter) {
    const env = getEnv();
    rateLimiter = new Bottleneck({
      minTime: 1000 / env.SEC_RATE_LIMIT_RPS, // milliseconds between requests
      maxConcurrent: env.SEC_MAX_CONCURRENCY,
    });
  }
  return rateLimiter;
}

function getConcurrencyLimiter() {
  if (!concurrencyLimiter) {
    const env = getEnv();
    concurrencyLimiter = pLimit(env.SEC_MAX_CONCURRENCY);
  }
  return concurrencyLimiter;
}

interface RetryOptions {
  maxRetries?: number;
  baseDelay?: number;
  maxDelay?: number;
}

const DEFAULT_RETRY_OPTIONS: Required<RetryOptions> = {
  maxRetries: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 30000, // 30 seconds
};

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  retryOptions: RetryOptions = {}
): Promise<Response> {
  const { maxRetries, baseDelay, maxDelay } = {
    ...DEFAULT_RETRY_OPTIONS,
    ...retryOptions,
  };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);

      // If rate limited or server error, retry
      if (response.status === 429 || response.status === 503) {
        if (attempt < maxRetries) {
          const delay = Math.min(
            baseDelay * Math.pow(2, attempt),
            maxDelay
          );
          await sleep(delay);
          continue;
        } else {
          // Max retries reached, throw error
          throw new Error(
            `HTTP ${response.status}: ${response.statusText} for ${url} after ${maxRetries + 1} attempts`
          );
        }
      }

      // For other errors, throw immediately
      if (!response.ok && response.status !== 429 && response.status !== 503) {
        throw new Error(
          `HTTP ${response.status}: ${response.statusText} for ${url}`
        );
      }

      return response;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // If it's a network error and we have retries left, retry
      if (attempt < maxRetries) {
        const delay = Math.min(
          baseDelay * Math.pow(2, attempt),
          maxDelay
        );
        await sleep(delay);
        continue;
      }
    }
  }

  throw lastError || new Error(`Failed to fetch ${url} after ${maxRetries + 1} attempts`);
}

export interface SECHttpOptions extends RequestInit {
  retry?: RetryOptions;
}

/**
 * HTTP client for SEC EDGAR API with rate limiting and retry logic
 */
export class SECHttp {
  private userAgent: string;

  constructor(userAgent?: string) {
    this.userAgent = userAgent || getEnv().SEC_USER_AGENT;
  }

  /**
   * Make a GET request to the SEC API with rate limiting and retries
   */
  async get(url: string, options: SECHttpOptions = {}): Promise<Response> {
    const { retry, ...fetchOptions } = options;

    const requestOptions: RequestInit = {
      ...fetchOptions,
      method: 'GET',
      headers: {
        'User-Agent': this.userAgent,
        'Accept': 'application/json',
        ...fetchOptions.headers,
      },
    };

    // Apply both rate limiting and concurrency limiting
    return getConcurrencyLimiter()(() =>
      getRateLimiter().schedule(() => fetchWithRetry(url, requestOptions, retry))
    );
  }

  /**
   * Make a GET request and parse JSON response
   */
  async getJson<T>(url: string, options: SECHttpOptions = {}): Promise<T> {
    const response = await this.get(url, options);
    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status}: ${response.statusText} for ${url}`
      );
    }
    return response.json() as Promise<T>;
  }

  /**
   * Make a GET request and return text response
   */
  async getText(url: string, options: SECHttpOptions = {}): Promise<string> {
    const response = await this.get(url, options);
    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status}: ${response.statusText} for ${url}`
      );
    }
    return response.text();
  }
}

// Singleton instance
export const secHttp = new SECHttp();
