import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { HttpError } from '../utils/http-error.js';

function formatError(error) {
  if (error instanceof HttpError) {
    return { status: error.status, code: error.code, message: error.message, details: error.details };
  }

  if (error instanceof ZodError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      details: error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
    };
  }

  if (error?.type === 'entity.parse.failed') {
    return { status: 400, code: 'INVALID_JSON', message: 'Request body must contain valid JSON.' };
  }

  if (error?.type === 'entity.too.large') {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds the 32 KB limit.' };
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Data validation failed.',
      details: Object.values(error.errors).map(({ path, message }) => ({ path, message })),
    };
  }

  if (error instanceof mongoose.Error.CastError) {
    return { status: 400, code: 'INVALID_VALUE', message: `Invalid value for ${error.path}.` };
  }

  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern ?? {})[0];
    return {
      status: 409,
      code: 'DUPLICATE_RESOURCE',
      message: field ? `A record with this ${field} already exists.` : 'A duplicate record already exists.',
    };
  }

  return { status: 500, code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' };
}

export function errorHandler(error, request, response, _next) {
  const formatted = formatError(error);
  if (formatted.status >= 500) {
    console.error(JSON.stringify({
      level: 'error',
      event: 'http.error',
      requestId: response.getHeader('X-Request-Id'),
      message: error.message,
      stack: process.env.NODE_ENV === 'production' ? undefined : error.stack,
    }));
  }

  const body = {
    error: {
      code: formatted.code,
      message: formatted.message,
      ...(formatted.details ? { details: formatted.details } : {}),
      requestId: response.getHeader('X-Request-Id'),
    },
  };
  return response.status(formatted.status).json(body);
}
