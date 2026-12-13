import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME, AUTH_TOKEN_TTL_SECONDS, CSRF_COOKIE_NAME } from '../services/auth.service.js';

const cookieBaseOptions = {
  path: '/',
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
};

export function setAuthCookies(response, { token, csrfToken }) {
  response.cookie(AUTH_COOKIE_NAME, token, {
    ...cookieBaseOptions,
    httpOnly: true,
    maxAge: AUTH_TOKEN_TTL_SECONDS * 1000,
  });
  response.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...cookieBaseOptions,
    httpOnly: false,
    maxAge: AUTH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function clearAuthCookies(response) {
  response.clearCookie(AUTH_COOKIE_NAME, { ...cookieBaseOptions, httpOnly: true });
  response.clearCookie(CSRF_COOKIE_NAME, { ...cookieBaseOptions, httpOnly: false });
}
