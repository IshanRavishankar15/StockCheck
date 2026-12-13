import { timingSafeEqual } from 'node:crypto';
import { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME } from '../services/auth.service.js';
import { HttpError } from '../utils/http-error.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function verifyTrustedOrigin(request, _response, next) {
  if (SAFE_METHODS.has(request.method)) return next();

  const origin = request.get('origin');
  if (origin !== request.app.locals.clientOrigin) {
    return next(new HttpError(403, 'UNTRUSTED_ORIGIN', 'Request origin is not allowed.'));
  }
  return next();
}

function tokensMatch(cookieToken, headerToken) {
  if (typeof cookieToken !== 'string' || typeof headerToken !== 'string') return false;
  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);
  return cookieBuffer.length === headerBuffer.length && timingSafeEqual(cookieBuffer, headerBuffer);
}

export function requireCsrf(request, _response, next) {
  if (!tokensMatch(request.cookies?.[CSRF_COOKIE_NAME], request.get('x-csrf-token'))) {
    return next(new HttpError(403, 'CSRF_VALIDATION_FAILED', 'CSRF token is missing or invalid.'));
  }
  return next();
}

export function requireCsrfForLogout(request, response, next) {
  if (!request.cookies?.[AUTH_COOKIE_NAME]) return next();
  return requireCsrf(request, response, next);
}
