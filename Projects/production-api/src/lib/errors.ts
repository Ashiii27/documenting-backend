// What can go wrong, without a word about HTTP. The number belonging to it is in errorHandler.ts.
export type ErrorCode =
  | 'invalid_input' | 'not_logged_in' | 'wrong_login' | 'not_allowed' | 'not_found'
  | 'email_taken' | 'key_reused' | 'too_many_requests';

export class AppError extends Error {
  override name = 'AppError';
  readonly code: ErrorCode;
  readonly fields: { name: string; problem: string }[] | undefined;
  constructor(code: ErrorCode, message: string, fields?: { name: string; problem: string }[]) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

/** Prisma's code for a broken rule in the database, such as P2002 for "exists already". */
export const dbCode = (err: unknown) =>
  err instanceof Error && 'code' in err && typeof err.code === 'string' ? err.code : undefined;
