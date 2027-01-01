import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { createMetrics } from './metrics.js';
import { createDatabase } from './db.js';
import { createApp } from './app.js';

const config = loadConfig();
const logger = createLogger(config);
const metrics = createMetrics();
const db = createDatabase(config, logger);
const app = createApp({ config, logger, metrics, db });

async function start() {
  try {
    await db.initSchema();
    metrics.dbConnected.set(1);
    logger.info('Database schema verified');
  } catch (err) {
    metrics.dbConnected.set(0);
    logger.error({ err }, 'Initial database setup failed; readiness probe will stay 503 until DB is reachable');
  }

  const server = app.listen(config.port, () => {
    logger.info({ port: config.port }, 'taskflow-api listening');
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    app.locals.setShuttingDown(true);
    logger.info({ signal }, 'Graceful shutdown initiated');

    const forceTimer = setTimeout(() => {
      logger.error('Shutdown timeout exceeded; forcing exit');
      process.exit(1);
    }, config.shutdownTimeoutMs);
    forceTimer.unref();

    server.close(async () => {
      try {
        await db.close();
        logger.info('Closed PostgreSQL pool');
      } catch (err) {
        logger.error({ err }, 'Error closing PostgreSQL pool');
      } finally {
        clearTimeout(forceTimer);
        process.exit(0);
      }
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
