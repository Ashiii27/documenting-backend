// What can go wrong in our library. Without a word about HTTP.
export class RuleError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// The only place that knows which rule becomes which number.
const STATUS = { not_found: 404, no_copy_left: 409, already_borrowed: 409, too_many_loans: 409, already_returned: 409 };

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof RuleError) return res.status(STATUS[err.code] ?? 409).json({ code: err.code, detail: err.message });
  if (err.name === 'InputError') return res.status(422).json({ code: 'invalid', fields: err.fields });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ code: 'broken_json' });
  console.error(err);
  res.status(500).json({ code: 'internal', detail: 'something went wrong' });
}
