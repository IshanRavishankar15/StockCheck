const CSRF_COOKIE_NAME = 'stockcheck_csrf';

export class ApiError extends Error {
  constructor({ message, status, code, details, requestId }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

function getCookie(name) {
  const prefix = `${name}=`;
  const part = document.cookie.split('; ').find((value) => value.startsWith(prefix));
  return part ? decodeURIComponent(part.slice(prefix.length)) : undefined;
}

export async function apiRequest(path, { method = 'GET', body, headers = {}, signal } = {}) {
  const requestHeaders = new Headers(headers);
  const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
  if (unsafe) {
    const csrfToken = getCookie(CSRF_COOKIE_NAME);
    if (csrfToken) requestHeaders.set('X-CSRF-Token', csrfToken);
  }

  let response;
  try {
    response = await fetch(path, {
      method,
      headers: requestHeaders,
      credentials: 'include',
      signal,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError({ message: 'Unable to reach StockCheck. Check your connection and try again.', code: 'NETWORK_ERROR' });
  }

  if (response.status === 204) return null;
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError({ message: 'The server returned an unreadable response.', status: response.status, code: 'INVALID_RESPONSE' });
  }

  if (!response.ok) {
    const error = payload.error ?? {};
    throw new ApiError({
      message: error.message ?? 'The request could not be completed.',
      status: response.status,
      code: error.code ?? 'REQUEST_FAILED',
      details: error.details,
      requestId: error.requestId,
    });
  }
  return payload.data;
}

export const authApi = {
  currentUser: ({ signal } = {}) => apiRequest('/api/v1/auth/me', { signal }),
  login: (credentials) => apiRequest('/api/v1/auth/login', { method: 'POST', body: credentials }),
  register: (details) => apiRequest('/api/v1/auth/register', { method: 'POST', body: details }),
  logout: () => apiRequest('/api/v1/auth/logout', { method: 'POST' }),
};
