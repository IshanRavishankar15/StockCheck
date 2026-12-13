import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { createAuthRateLimiter } from '../src/middleware/auth-rate-limit.js';
import { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME } from '../src/services/auth.service.js';
import { User } from '../src/models/user.model.js';

const origin = 'http://localhost:5173';
const testPassword = 'inventory-password-1';
let emailSequence = 0;

function newEmail() {
  emailSequence += 1;
  return `stockcheck-${emailSequence}@example.test`;
}

function cookiePair(setCookieHeaders, cookieName) {
  const header = setCookieHeaders.find((value) => value.startsWith(`${cookieName}=`));
  return header?.split(';', 1)[0];
}

async function register(email = newEmail()) {
  const response = await request(app)
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .send({ name: 'Inventory Owner', email, password: testPassword })
    .expect(201);
  return { email, response };
}

describe('authentication endpoints', () => {
  it('registers a user, hashes the password, and sets protected session cookies', async () => {
    const email = newEmail();
    const { response } = await register(email);
    const storedUser = await User.findOne({ email }).select('+passwordHash');
    const cookies = response.headers['set-cookie'];
    const authCookie = cookies.find((value) => value.startsWith(`${AUTH_COOKIE_NAME}=`));
    const csrfCookie = cookies.find((value) => value.startsWith(`${CSRF_COOKIE_NAME}=`));

    expect(response.body.data.user).toMatchObject({ name: 'Inventory Owner', email });
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
    expect(storedUser.passwordHash).not.toBe(testPassword);
    expect(storedUser.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(authCookie).toContain('HttpOnly');
    expect(authCookie).toContain('SameSite=Lax');
    expect(csrfCookie).not.toContain('HttpOnly');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('rejects duplicate emails and invalid registration input', async () => {
    const email = newEmail();
    await register(email);

    const duplicate = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({ name: 'Another User', email: email.toUpperCase(), password: testPassword })
      .expect(409);
    const invalid = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({ name: '', email: 'not-an-email', password: 'short' })
      .expect(400);

    expect(duplicate.body.error.code).toBe('DUPLICATE_RESOURCE');
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in with valid credentials and gives a generic error for invalid credentials', async () => {
    const email = newEmail();
    await register(email);

    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email, password: 'incorrect-password' })
      .expect(401);
    const unknownUser = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: newEmail(), password: testPassword })
      .expect(401);
    const goodLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: email.toUpperCase(), password: testPassword })
      .expect(200);

    expect(badLogin.body.error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(badLogin.body.error.message).not.toContain(email);
    expect(unknownUser.body.error.message).toBe(badLogin.body.error.message);
    expect(goodLogin.body.data.user.email).toBe(email);
    expect(goodLogin.headers['set-cookie'].some((value) => value.startsWith(`${AUTH_COOKIE_NAME}=`))).toBe(true);
  });

  it('protects the current-user endpoint and scopes the response to the session owner', async () => {
    const first = await register();
    const second = await register();

    await request(app).get('/api/v1/auth/me').expect(401);
    await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`${AUTH_COOKIE_NAME}=tampered.token.value`])
      .expect(401);

    const firstMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [cookiePair(first.response.headers['set-cookie'], AUTH_COOKIE_NAME)])
      .expect(200);
    const secondMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [cookiePair(second.response.headers['set-cookie'], AUTH_COOKIE_NAME)])
      .expect(200);

    expect(firstMe.body.data.user.email).toBe(first.email);
    expect(secondMe.body.data.user.email).toBe(second.email);
    expect(firstMe.body.data.user.id).not.toBe(secondMe.body.data.user.id);
  });

  it('requires a valid CSRF token to log out an active session and clears its cookies', async () => {
    const { response: session } = await register();
    const cookies = session.headers['set-cookie'];
    const authPair = cookiePair(cookies, AUTH_COOKIE_NAME);
    const csrfPair = cookiePair(cookies, CSRF_COOKIE_NAME);
    const csrfValue = csrfPair.slice(CSRF_COOKIE_NAME.length + 1);

    const rejected = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('Cookie', [authPair, csrfPair])
      .set('X-CSRF-Token', 'incorrect')
      .expect(403);
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('Cookie', [authPair, csrfPair])
      .set('X-CSRF-Token', csrfValue)
      .expect(204);

    expect(rejected.body.error.code).toBe('CSRF_VALIDATION_FAILED');
    expect(logout.headers['set-cookie'].find((value) => value.startsWith(`${AUTH_COOKIE_NAME}=`))).toContain('Expires=Thu, 01 Jan 1970');
  });

  it('rejects unsafe requests from untrusted or missing origins', async () => {
    const crossOrigin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://attacker.example')
      .send({ email: 'person@example.test', password: testPassword })
      .expect(403);
    const missingOrigin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'person@example.test', password: testPassword })
      .expect(403);

    expect(crossOrigin.body.error.code).toBe('UNTRUSTED_ORIGIN');
    expect(missingOrigin.body.error.code).toBe('UNTRUSTED_ORIGIN');
  });

  it('limits repeated authentication attempts with the standard error envelope', async () => {
    const limiterApp = express();
    limiterApp.use((request, response, next) => {
      response.setHeader('X-Request-Id', 'rate-limit-test');
      next();
    });
    limiterApp.post('/login', createAuthRateLimiter({ limit: 2, windowMs: 60_000 }), (_req, res) => {
      res.status(200).json({ data: { status: 'accepted' } });
    });

    await request(limiterApp).post('/login').expect(200);
    await request(limiterApp).post('/login').expect(200);
    const limited = await request(limiterApp).post('/login').expect(429);

    expect(limited.body.error).toMatchObject({ code: 'RATE_LIMITED', requestId: 'rate-limit-test' });
  });
});
