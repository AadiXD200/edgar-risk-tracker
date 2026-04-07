import Fastify from 'fastify';
import { getEnv } from './config/env.js';
import healthRoutes from './routes/health.js';
import reportsRoutes from './routes/reports.js';
import jobsRoutes from './routes/jobs.js';
import searchRoutes from './routes/search.js';
import companiesRoutes from './routes/companies.js';
import pino from 'pino';

const env = getEnv();

const logger = pino({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  transport: env.NODE_ENV === 'development' ? {
    target: 'pino-pretty',
    options: {
      colorize: true,
    },
  } : undefined,
});

export async function buildApp() {
  const app = Fastify({
    logger,
  });

  // CORS - use compatible version
  await app.register(async function (fastify) {
    fastify.addHook('onRequest', async (request, reply) => {
      reply.header('Access-Control-Allow-Origin', '*');
      reply.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      reply.header('Access-Control-Allow-Headers', 'Content-Type');
    });
    
    fastify.options('*', async (request, reply) => {
      return reply.send();
    });
  });

  // Error handler
  app.setErrorHandler((error, request, reply) => {
    app.log.error(error);

    if (error.validation) {
      return reply.status(400).send({
        error: 'Validation error',
        details: error.validation,
      });
    }

    return reply.status(error.statusCode || 500).send({
      error: error.message || 'Internal server error',
    });
  });

  // Register routes
  await app.register(healthRoutes, { prefix: '/api/v1' });
  await app.register(reportsRoutes, { prefix: '/api/v1/reports' });
  await app.register(jobsRoutes, { prefix: '/api/v1/jobs' });
  await app.register(searchRoutes, { prefix: '/api/v1/search' });
  await app.register(companiesRoutes, { prefix: '/api/v1/companies' });

  return app;
}
