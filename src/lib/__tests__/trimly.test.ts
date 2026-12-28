import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatDateLabel,
  formatTimeIst,
  formatTimeRangeIst,
  formatWallTime,
  getDayOfWeek,
  istDateTimeToIso,
  toIstDateString,
} from '../datetime';
import { formatDuration, formatInr, safeExternalUrl } from '../format';
import {
  customerDetailsSchema,
  formatPhoneDisplay,
  normalizeIndianPhone,
  salonDetailsSchema,
  serviceFormSchema,
} from '../validation';

describe('Asia/Kolkata datetime utilities', () => {
  it('converts IST wall-clock time to exact UTC ISO timestamp', () => {
    const iso = istDateTimeToIso('2026-12-28', '10:30');
    expect(iso).toBe('2026-12-28T05:00:00.000Z');
    expect(formatTimeIst(iso)).toBe('10:30 AM');
  });

  it('handles midnight boundary in Asia/Kolkata correctly', () => {
    // 2026-12-28T19:00:00Z is 2026-12-29 00:30 IST
    expect(toIstDateString('2026-12-28T19:00:00.000Z')).toBe('2026-12-29');
    expect(toIstDateString('2026-12-28T18:29:59.000Z')).toBe('2026-12-28');
  });

  it('formats ranges and wall times consistently', () => {
    const start = istDateTimeToIso('2026-12-29', '14:00');
    const end = istDateTimeToIso('2026-12-29', '14:50');
    expect(formatTimeRangeIst(start, end)).toBe('2:00 PM – 2:50 PM');
    expect(formatWallTime('09:30')).toBe('9:30 AM');
    expect(formatWallTime('21:00')).toBe('9:00 PM');
  });

  it('computes calendar days and labels without DST drift', () => {
    expect(addDays('2026-12-28', 4)).toBe('2027-01-01');
    expect(getDayOfWeek('2026-12-28')).toBe(1); // Monday
    expect(formatDateLabel('2026-12-28', '2026-12-28')).toBe('Today');
    expect(formatDateLabel('2026-12-29', '2026-12-28')).toBe('Tomorrow');
  });
});

describe('Indian phone and form validation', () => {
  it('normalizes valid Indian mobile numbers', () => {
    expect(normalizeIndianPhone('9845012345')).toBe('+919845012345');
    expect(normalizeIndianPhone('+91 98450 12345')).toBe('+919845012345');
    expect(normalizeIndianPhone('09845012345')).toBe('+919845012345');
    expect(formatPhoneDisplay('9845012345')).toBe('+91 98450 12345');
  });

  it('rejects invalid phone numbers', () => {
    expect(normalizeIndianPhone('1234567890')).toBeNull();
    expect(normalizeIndianPhone('98450')).toBeNull();
    expect(normalizeIndianPhone('abc')).toBeNull();
  });

  it('validates guest booking details', () => {
    expect(
      customerDetailsSchema.safeParse({ name: 'Rohan  Sharma', phone: '9845012345' }).success,
    ).toBe(true);
    expect(
      customerDetailsSchema.safeParse({ name: 'R', phone: '9845012345' }).success,
    ).toBe(false);
    expect(
      customerDetailsSchema.safeParse({ name: 'Rohan', phone: '5551234' }).success,
    ).toBe(false);
  });

  it('validates service and salon settings schemas', () => {
    expect(
      serviceFormSchema.safeParse({
        name: 'Fade Cut',
        description: '',
        price_inr: '650',
        duration_minutes: '30',
        is_published: true,
      }).success,
    ).toBe(true);

    expect(
      salonDetailsSchema.safeParse({
        name: 'Trimly Studio',
        tagline: 'Sharp cuts',
        address: '12th Main Road',
        city: 'Bengaluru',
        landmark: '',
        phone: '+91 98450 12345',
        directions_url: 'javascript:alert(1)',
        slot_interval_minutes: 15,
        booking_lead_minutes: 15,
        booking_horizon_days: 14,
        barber_name: 'Arjun',
        barber_bio: '',
      }).success,
    ).toBe(false);
  });
});

describe('Formatting and URL safety helpers', () => {
  it('formats INR and durations properly', () => {
    expect(formatInr(600)).toBe('₹600');
    expect(formatInr(1250)).toBe('₹1,250');
    expect(formatDuration(30)).toBe('30 min');
    expect(formatDuration(60)).toBe('1 hr');
    expect(formatDuration(90)).toBe('1 hr 30 min');
  });

  it('allows only http/https external links', () => {
    expect(safeExternalUrl('https://maps.google.com/?q=test')).toBe('https://maps.google.com/?q=test');
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
  });
});
