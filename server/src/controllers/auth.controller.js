import { authenticateUser, createSession, registerUser, toPublicUser } from '../services/auth.service.js';
import { clearAuthCookies, setAuthCookies } from '../middleware/auth-cookies.js';

export async function register(request, response) {
  const user = await registerUser(request.validated.body);
  setAuthCookies(response, createSession(user));
  return response.status(201).json({ data: { user: toPublicUser(user) } });
}

export async function login(request, response) {
  const user = await authenticateUser(request.validated.body);
  setAuthCookies(response, createSession(user));
  return response.status(200).json({ data: { user: toPublicUser(user) } });
}

export function currentUser(request, response) {
  return response.status(200).json({ data: { user: toPublicUser(request.user) } });
}

export function logout(_request, response) {
  clearAuthCookies(response);
  return response.status(204).end();
}
