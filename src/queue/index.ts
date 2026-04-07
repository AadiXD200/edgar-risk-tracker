import { Queue, Worker } from 'bullmq';
import { getEnv } from '../config/env.js';
import Redis from 'ioredis';

// Redis connection
let redisInstance: Redis | null = null;

export function getRedis(): Redis | null {
  if (!redisInstance) {
    const env = getEnv();
    if (!env.REDIS_URL) {
      // Return null in test mode if Redis is not configured
      if (env.NODE_ENV === 'test') {
        return null;
      }
      throw new Error('REDIS_URL is required');
    }
    redisInstance = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
    });
  }
  return redisInstance;
}

export const redis = getRedis()!;

// Queue for risk diff jobs
let riskDiffQueueInstance: Queue | null = null;

export function getRiskDiffQueue(): Queue | null {
  const redisConn = getRedis();
  if (!redisConn) {
    return null;
  }
  if (!riskDiffQueueInstance) {
    riskDiffQueueInstance = new Queue('risk-diff', {
      connection: redisConn,
      defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: {
      age: 3600, // Keep completed jobs for 1 hour
      count: 100, // Keep last 100 completed jobs
    },
    removeOnFail: {
      age: 86400, // Keep failed jobs for 24 hours
    },
  },
    });
  }
  return riskDiffQueueInstance;
}

export const riskDiffQueue = getRiskDiffQueue()!;

/**
 * Test Redis connection
 */
export async function testRedisConnection(): Promise<boolean> {
  try {
    const env = getEnv();
    if (!env.REDIS_URL) {
      return false;
    }
    const redisConn = getRedis();
    if (!redisConn) {
      return false;
    }
    await redisConn.ping();
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Close Redis connection
 */
export async function closeRedis(): Promise<void> {
  if (redisInstance) {
    await redisInstance.quit();
    redisInstance = null;
  }
}
