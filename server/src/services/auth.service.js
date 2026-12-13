import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { HttpError } from '../utils/http-error.js';

const BCRYPT_ROUNDS = 12;
export const AUTH_COOKIE_NAME = 'stockcheck_token';
export const CSRF_COOKIE_NAME = 'stockcheck_csrf';
export const AUTH_TOKEN_TTL_SECONDS = 2 * 60 * 60;
const JWT_ISSUER = 'stockcheck-api';
const JWT_AUDIENCE = 'stockcheck-client';
let dummyHashPromise;

export function toPublicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export async function registerUser({ name, email, password }) {
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Password must be no more than 72 UTF-8 bytes.');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });
  return user;
}

export async function authenticateUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!dummyHashPromise) dummyHashPromise = bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_ROUNDS);
  const passwordHash = user?.passwordHash ?? await dummyHashPromise;
  const passwordMatches = await bcrypt.compare(password, passwordHash);

  if (!user || !passwordMatches) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  return user;
}

export function createSession(user) {
  const token = jwt.sign({}, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(user._id),
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: AUTH_TOKEN_TTL_SECONDS,
  });

  return {
    token,
    csrfToken: randomBytes(32).toString('base64url'),
  };
}

export function verifySessionToken(token) {
  return jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}
