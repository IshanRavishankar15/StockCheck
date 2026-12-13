import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { errorHandler } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';
import { apiRouter } from './routes/index.js';
import { HttpError } from './utils/http-error.js';
import { env } from './config/env.js';

export const app = express();

app.disable('x-powered-by');
app.use(requestLogger);
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '32kb' }));

app.get('/health/live', (_request, response) => {
  response.status(200).json({ data: { status: 'ok' } });
});

app.use('/api/v1', apiRouter);

app.use((_request, _response, next) => {
  next(new HttpError(404, 'NOT_FOUND', 'The requested resource was not found.'));
});

app.use(errorHandler);
