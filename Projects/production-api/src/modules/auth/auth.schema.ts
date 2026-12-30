import { z } from 'zod';

export const Email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const Register = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: Email,
  password: z.string().min(15, 'at least 15 characters. A sentence is fine').max(200), // length counts, not special characters
});
export const Login = z.strictObject({ email: Email, password: z.string().min(1).max(200) });
