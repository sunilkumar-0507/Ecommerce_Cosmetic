import { z } from 'zod';

/** Accepts `a,b` or repeated query keys and returns a de-duplicated string array. */
export const csvList = (max = 20) =>
  z.preprocess((v) => {
    if (v == null || v === '') return [];
    const arr = Array.isArray(v) ? v : [v];
    return [...new Set(arr.flatMap((s) => String(s).split(',')).map((s) => s.trim()).filter(Boolean))];
  }, z.array(z.string().regex(/^[a-z0-9-]{1,60}$/)).max(max));

export const intParam = z.coerce.number().int().positive();
export const page = z.coerce.number().int().min(1).max(10_000).default(1);
export const optionalInt = z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().int().min(0).optional());
export const rupeesToPaise = z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().min(0).max(1_000_000).transform((r) => Math.round(r * 100)).optional());

export const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(255);
export const phoneIN = z.string().trim().regex(/^(\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');
export const pincode = z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code');
export const password = z.string().min(10, 'Use at least 10 characters').max(128)
  .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), 'Include at least one letter and one number');

export const addressSchema = z.object({
  label: z.string().trim().max(50).default('Home'),
  full_name: z.string().trim().min(2, 'Enter the recipient name').max(150),
  phone: phoneIN,
  line1: z.string().trim().min(3, 'Enter the street address').max(255),
  line2: z.string().trim().max(255).optional().default(''),
  city: z.string().trim().min(2, 'Enter the city').max(100),
  state: z.string().trim().min(2, 'Enter the state').max(100),
  postal_code: pincode,
  is_default: z.boolean().optional().default(false),
});

export const dateish = z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.date().nullable());
