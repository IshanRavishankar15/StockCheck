import mongoose from 'mongoose';
import { app } from './app.js';
import { env } from './config/env.js';

let httpServer;
let shuttingDown = false;

async function start() {
  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10_000,
  });

  httpServer = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`StockCheck API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}; shutting down gracefully.`);

  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await mongoose.disconnect();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

start().catch(async (error) => {
  console.error('Unable to start StockCheck API:', error.message);
  await mongoose.disconnect();
  process.exit(1);
});
