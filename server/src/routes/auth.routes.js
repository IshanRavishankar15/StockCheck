import { Router } from 'express';
import { currentUser, login, logout, register } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authRateLimiter } from '../middleware/auth-rate-limit.js';
import { requireCsrfForLogout } from '../middleware/csrf-protection.js';
import { validateRequest } from '../middleware/validate-request.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';

export const authRouter = Router();

authRouter.post('/register', authRateLimiter, validateRequest(registerSchema), register);
authRouter.post('/login', authRateLimiter, validateRequest(loginSchema), login);
authRouter.post('/logout', requireCsrfForLogout, logout);
authRouter.get('/me', authenticate, currentUser);
