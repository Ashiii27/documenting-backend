import type { z } from 'zod';
import { AppError } from './errors.ts';

/** Checks what comes from outside. What comes back has the right type, without any `as`. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  throw new AppError('invalid_input', 'some of the input is wrong', result.error.issues.map((i) => ({
    name: i.path.join('.') || ('keys' in i ? i.keys.join(', ') : ''),
    problem: i.message,
  })));
}
