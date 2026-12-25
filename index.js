import 'dotenv/config';
import config from './config.js';
import { startConnection, stopConnection } from './connection/connect.js';
import { logger } from './lib/logger.js';

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down');
  stopConnection();
  process.exitCode = 0;
  setTimeout(() => process.exit(), 500).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Uncaught exception; terminating for supervisor recovery');
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled promise rejection; terminating for supervisor recovery');
  process.exit(1);
});

logger.info({ botName: config.botName }, 'Starting WhatsApp bot');
startConnection().catch((error) => {
  logger.fatal({ err: error }, 'Could not start WhatsApp connection');
  process.exitCode = 1;
});
