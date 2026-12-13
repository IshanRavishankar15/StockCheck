import { randomUUID } from 'node:crypto';

export function requestLogger(request, response, next) {
  const requestId = randomUUID();
  const startedAt = process.hrtime.bigint();
  response.setHeader('X-Request-Id', requestId);

  response.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    console.info(JSON.stringify({
      level: 'info',
      event: 'http.request',
      requestId,
      method: request.method,
      path: request.path,
      status: response.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    }));
  });

  next();
}
