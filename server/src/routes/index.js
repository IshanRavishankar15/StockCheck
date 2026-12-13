import { Router } from 'express';
import mongoose from 'mongoose';
import { authRouter } from './auth.routes.js';
import { catalogRouter } from './catalog.routes.js';
import { dashboardRouter } from './dashboard.routes.js';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/', catalogRouter);

apiRouter.get('/health', (_request, response) => {
  const connected = mongoose.connection.readyState === 1;

  response.status(connected ? 200 : 503).json({
    data: {
      status: connected ? 'ok' : 'unavailable',
      database: connected ? 'connected' : 'disconnected',
    },
  });
});
