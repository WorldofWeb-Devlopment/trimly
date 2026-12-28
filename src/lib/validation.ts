import { z } from 'zod';

/**
 * Mirrors public.normalize_indian_phone in PostgreSQL.
 * Accepts 10 digits (starting 6-9) with optional +91, 91, or leading 0.
 */
export function normalizeIndianPhone(input: string): string | null {
  const digits = input.trim().replace(/\D/g, '');
  let core = digits;

  if (core.length === 12 && core.startsWith('91')) {
    core = core.slice(2);
  } else if (core.length === 11 && core.startsWith('0')) {
    core = core.slice(1);
  }

  if (/^[6-9]\d{9}$/.test(core)) {
    return `+91${core}`;
  }
  return null;
}

export function formatPhoneDisplay(phone: string): string {
  const normalized = normalizeIndianPhone(phone);
  if (!normalized) return phone;
  const local = normalized.slice(3);
  return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
}

export const customerDetailsSchema = z.object({
  name: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ' '))
    .refine((v) => v.length >= 2 && v.length <= 80, {
      message: 'Please enter your full name (2 to 80 characters).',
    }),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizeIndianPhone(v) !== null, {
      message: 'Enter a valid 10-digit Indian mobile number.',
    }),
  notes: z.string().trim().max(200, 'Notes must be 200 characters or fewer.').optional().default(''),
});

export const serviceFormSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80, 'Name must be 80 characters or fewer.'),
  description: z.string().trim().max(240, 'Description must be 240 characters or fewer.').default(''),
  price_inr: z.coerce
    .number()
    .int('Price must be a whole rupee amount.')
    .min(0, 'Price cannot be negative.')
    .max(100000, 'Price cannot exceed ₹1,00,000.'),
  duration_minutes: z.coerce
    .number()
    .int('Duration must be a whole number of minutes.')
    .min(5, 'Duration must be at least 5 minutes.')
    .max(480, 'Duration cannot exceed 480 minutes.'),
  is_published: z.boolean().default(true),
});

export const salonDetailsSchema = z.object({
  name: z.string().trim().min(2, 'Salon name is required.').max(100),
  tagline: z.string().trim().max(160).default(''),
  address: z.string().trim().min(4, 'Address is required.').max(240),
  city: z.string().trim().min(2, 'City is required.').max(80),
  landmark: z.string().trim().max(120).default(''),
  phone: z.string().trim().max(24).default(''),
  directions_url: z
    .string()
    .trim()
    .refine((val) => val === '' || /^https?:\/\//i.test(val), {
      message: 'Directions link must start with https:// or http://',
    }),
  slot_interval_minutes: z.union([z.literal(15), z.literal(20), z.literal(30), z.literal(60)]),
  booking_lead_minutes: z.coerce.number().int().min(0).max(240),
  booking_horizon_days: z.coerce.number().int().min(1).max(60),
  barber_name: z.string().trim().min(2, 'Barber name is required.').max(80),
  barber_bio: z.string().trim().max(240).default(''),
});

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `trm-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}
