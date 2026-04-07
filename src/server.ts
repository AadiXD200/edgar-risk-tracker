import { buildApp } from './app.js';
import { getEnv } from './config/env.js';
import { closeDb } from './db/index.js';
import { closeRedis, riskDiffWorker } from './queue/index.js';

const env = getEnv();

async function start() {
  const app = await buildApp();

  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' });
    console.log(`Server listening on port ${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully');
  await riskDiffWorker.close();
  await closeRedis();
  await closeDb();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully');
  await riskDiffWorker.close();
  await closeRedis();
  await closeDb();
  process.exit(0);
});

start();
