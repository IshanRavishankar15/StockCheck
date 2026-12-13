import { User } from '../models/user.model.js';
import { AUTH_COOKIE_NAME, verifySessionToken } from '../services/auth.service.js';
import { HttpError } from '../utils/http-error.js';

export async function authenticate(request, _response, next) {
  const token = request.cookies?.[AUTH_COOKIE_NAME];
  if (!token) return next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.'));

  let claims;
  try {
    claims = verifySessionToken(token);
  } catch {
    return next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.'));
  }

  const user = await User.findById(claims.sub).select('_id name email createdAt');
  if (!user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Authentication is required.'));

  request.user = user;
  return next();
}
