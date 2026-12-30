import type { ErrorRequestHandler } from 'express';
import { AppError, type ErrorCode } from '../lib/errors.ts';

// The only place that knows which mistake becomes which number.
const STATUS: Record<ErrorCode, number> = {
  invalid_input: 422, not_logged_in: 401, wrong_login: 401, not_allowed: 403, not_found: 404,
  email_taken: 409, key_reused: 422, too_many_requests: 429,
};

/** Express, body-parser & co. mark their own errors: 400 for broken JSON, 413 for too much, 415 for an odd charset. */
const statusFromExpress = (err: unknown) => {
  if (!(err instanceof Error) || !('status' in err) || typeof err.status !== 'number') return undefined;
  const fromExpress = 'expose' in err || err instanceof URIError;
  return fromExpress && err.status >= 400 && err.status < 500 ? err.status : undefined;
};

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) { // half of the answer is out already: only hanging up helps
    req.log.error({ err }, 'broke in the middle of the answer');
    return next(err);
  }
  const requestId = res.getHeader('x-request-id');
  if (err instanceof AppError) {
    if (STATUS[err.code] === 401) res.set('WWW-Authenticate', 'Bearer');
    return res.status(STATUS[err.code]).json({ code: err.code, detail: err.message, fields: err.fields, requestId });
  }
  const status = statusFromExpress(err);
  if (status) return res.status(status).json({ code: 'bad_request', detail: 'this request makes no sense', requestId });

  req.log.error({ err }, 'unexpected'); // everything for us …
  res.status(500).json({ code: 'internal', detail: 'something went wrong', requestId }); // … and nothing for others
};
