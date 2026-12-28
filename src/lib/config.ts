export const SALON_TIMEZONE = 'Asia/Kolkata' as const;
export const IST_OFFSET_MINUTES = 330; // +05:30

export const ENV = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '',
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '',
  publicBaseUrl: (import.meta.env.VITE_PUBLIC_BOOKING_URL as string | undefined)?.trim() ?? '',
  defaultSalonSlug: (import.meta.env.VITE_DEFAULT_SALON_SLUG as string | undefined)?.trim() ?? '',
};

export const isSupabaseConfigured = Boolean(ENV.supabaseUrl && ENV.supabaseAnonKey);

/**
 * Builds the canonical shareable booking URL used for the WhatsApp link and downloadable QR code.
 * Uses VITE_PUBLIC_BOOKING_URL when configured, otherwise falls back to window.location.origin.
 */
export function getShareableBookingUrl(salonSlug?: string): string {
  const origin =
    ENV.publicBaseUrl.replace(/\/+$/, '') ||
    (typeof window !== 'undefined' ? window.location.origin : '');

  if (!origin) return '';

  const slug = salonSlug?.trim();
  if (slug && slug !== ENV.defaultSalonSlug) {
    return `${origin}/book/${encodeURIComponent(slug)}`;
  }
  return origin;
}
