import { HttpError } from '../utils/http-error.js';

export function validateRequest(schema, target = 'body') {
  return (request, _response, next) => {
    const result = schema.safeParse(request[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new HttpError(400, 'VALIDATION_ERROR', 'Request validation failed.', details));
    }

    request.validated ??= {};
    request.validated[target] = result.data;
    return next();
  };
}
