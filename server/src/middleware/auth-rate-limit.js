import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

export function createAuthRateLimiter({ limit = 10, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Try again later.',
        requestId: response.getHeader('X-Request-Id'),
      },
    }),
  });
}

export const authRateLimiter = createAuthRateLimiter({ limit: env.NODE_ENV === 'test' ? 1000 : 10 });
