// One shape for all errors: "Problem Details", RFC 9457.
export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    Object.assign(this, { status, code, fields });
  }
}

export function notFound(req) {
  throw new ApiError(404, 'no_such_address', `there is nothing at ${req.method} ${req.originalUrl.split('?')[0]}`);
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (!(err instanceof ApiError)) {
    if (err.type === 'entity.parse.failed') err = new ApiError(400, 'broken_json', 'the body is not valid JSON');
    else if (err.type === 'entity.too.large') err = new ApiError(413, 'too_large', 'the body is too large');
    else if (err instanceof URIError) err = new ApiError(400, 'broken_address', 'the address contains a broken % sign');
    else {
      console.error(err); // for us
      err = new ApiError(500, 'internal', 'something went wrong'); // for them
    }
  }
  res.status(err.status).type('application/problem+json')
    .send(JSON.stringify({ status: err.status, code: err.code, detail: err.message, fields: err.fields }));
}
