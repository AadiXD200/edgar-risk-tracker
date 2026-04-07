import { FastifyPluginAsync } from 'fastify';
import { testConnection } from '../db/index.js';
import { testRedisConnection } from '../queue/index.js';

const healthRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/health', async (request, reply) => {
    const dbConnected = await testConnection();
    const redisConnected = await testRedisConnection();

    const status = dbConnected && redisConnected ? 'healthy' : 'unhealthy';

    return reply.status(status === 'healthy' ? 200 : 503).send({
      status,
      timestamp: new Date().toISOString(),
      services: {
        database: dbConnected ? 'connected' : 'disconnected',
        redis: redisConnected ? 'connected' : 'disconnected',
      },
    });
  });
};

export default healthRoutes;
