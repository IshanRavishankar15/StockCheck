import { z } from 'zod';

const passwordSchema = z.string()
  .min(8, 'Use at least 8 characters.')
  .max(72, 'Use no more than 72 characters.')
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Password must be no more than 72 UTF-8 bytes.');

export const loginFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: passwordSchema,
});

export const registerFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: passwordSchema,
});
