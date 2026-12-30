import http from 'http';
import { env } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { createApp } from './app';
import { initSocket } from './services/socketService';
import { startSLAScheduler, stopSLAScheduler } from './services/slaService';
import { seedDatabase } from './seed/seedData';

async function bootstrap() {
  await connectDB();

  if (env.autoSeedEmptyDb) {
    await seedDatabase({ force: false });
  }

  const app = createApp();
  const server = http.createServer(app);
  initSocket(server);
  startSLAScheduler();

  server.listen(env.port, () => {
    console.log(`[CivicShield API] Listening on http://localhost:${env.port}`);
    console.log(`[CivicShield API] Health check: http://localhost:${env.port}/api/v1/health`);
  });

  const shutdown = async () => {
    console.log('\n[CivicShield API] Shutting down gracefully...');
    stopSLAScheduler();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[CivicShield API] Fatal startup error:', err);
  process.exit(1);
});
