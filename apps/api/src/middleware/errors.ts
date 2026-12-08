import type { Context } from 'hono';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import type { ApiErrorBody, ErrorCode } from '@lf/shared';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const fail = {
  unauthorized: (message = 'Please sign in to continue') =>
    new HttpError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'You do not have access to this') =>
    new HttpError(403, 'FORBIDDEN', message),
  notFound: (message = 'Not found') => new HttpError(404, 'NOT_FOUND', message),
  conflict: (message = 'That already exists') => new HttpError(409, 'CONFLICT', message),
  rateLimited: (message = 'Too many attempts. Try again later.') =>
    new HttpError(429, 'RATE_LIMITED', message),
  unavailable: (message = 'This feature is not configured on this server') =>
    new HttpError(503, 'UNAVAILABLE', message),
  validation: (fields: Record<string, string[]>, message = 'Please check the highlighted fields') =>
    new HttpError(400, 'VALIDATION_FAILED', message, fields),
};

export function zodFields(err: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    (fields[key] ??= []).push(issue.message);
  }
  return fields;
}

/** Validates input and converts a ZodError into a 400 with per-field messages. */
export function parse<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  try {
    return schema.parse(data);
  } catch (err) {
    if (err instanceof ZodError) throw fail.validation(zodFields(err));
    throw err;
  }
}

export function errorResponse(c: Context, err: unknown): Response {
  if (err instanceof HttpError) {
    const body: ApiErrorBody = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.fields ? { fields: err.fields } : {}),
      },
    };
    return c.json(body, err.status as never);
  }

  // Never leak database or stack detail to the client.
  console.error('[api] unhandled error:', err);
  const body: ApiErrorBody = {
    error: { code: 'INTERNAL', message: 'Something went wrong on our side.' },
  };
  return c.json(body, 500);
}
