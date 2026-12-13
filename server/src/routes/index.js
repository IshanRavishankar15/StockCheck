import { Router } from 'express';
import mongoose from 'mongoose';

export const apiRouter = Router();

apiRouter.get('/health', (_request, response) => {
  const connected = mongoose.connection.readyState === 1;

  response.status(connected ? 200 : 503).json({
    data: {
      status: connected ? 'ok' : 'unavailable',
      database: connected ? 'connected' : 'disconnected',
    },
  });
});
