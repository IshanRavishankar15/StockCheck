import { Router } from 'express';
import { dashboard } from '../controllers/dashboard.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateRequest } from '../middleware/validate-request.js';
import { dashboardQuerySchema } from '../validators/common.validator.js';

export const dashboardRouter = Router();
dashboardRouter.get('/', authenticate, validateRequest(dashboardQuerySchema, 'query'), dashboard);
