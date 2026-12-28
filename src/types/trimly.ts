export interface Salon {
  id: string;
  salon_code?: string;
  slug: string;
  name: string;
  tagline: string;
  address: string;
  city: string;
  landmark: string;
  phone: string;
  directions_url: string;
  timezone: 'Asia/Kolkata';
  slot_interval_minutes: 15 | 20 | 30 | 60;
  booking_lead_minutes: number;
  booking_horizon_days: number;
  is_published?: boolean;
}

export interface Barber {
  id: string;
  barber_code?: string;
  name: string;
  bio: string;
}

export interface OpeningHour {
  day_of_week: number; // 0 = Sun ... 6 = Sat
  is_open: boolean;
  open_time: string; // HH:MM
  close_time: string; // HH:MM
}

export interface Service {
  id: string;
  service_code?: string;
  name: string;
  description: string;
  price_inr: number;
  duration_minutes: number;
  sort_order: number;
  is_published?: boolean;
  is_active?: boolean;
}

export interface SalonPublicPayload {
  salon: Salon;
  barber: Barber | null;
  opening_hours: OpeningHour[];
  services: Service[];
}

export interface TimeSlot {
  start_at: string; // ISO timestamptz
  end_at: string;   // ISO timestamptz
  label: string;    // e.g. "10:30 AM"
}

export interface AvailabilityResult {
  ok: true;
  date: string; // YYYY-MM-DD in Asia/Kolkata
  is_open: boolean;
  open_time?: string;
  close_time?: string;
  reason: 'PAST_DATE' | 'BEYOND_HORIZON' | 'CLOSED' | 'NO_SLOTS' | null;
  slots: TimeSlot[];
}

export interface ConfirmedBooking {
  id: string;
  booking_ref: string;
  status: 'confirmed' | 'completed' | 'cancelled';
  service_name: string;
  price_inr: number;
  duration_minutes: number;
  customer_name: string;
  customer_phone: string;
  start_at: string;
  end_at: string;
  salon_name: string;
  salon_address: string;
  salon_city: string;
  salon_landmark: string;
  salon_phone: string;
  directions_url: string;
  timezone: string;
}

export type ReservationEntryType = 'booking' | 'block';
export type ReservationSource = 'online' | 'walk_in' | 'phone' | 'owner_block';
export type ReservationStatus = 'confirmed' | 'completed' | 'cancelled' | 'active' | 'removed';

export interface OwnerReservation {
  id: string;
  booking_code?: string | null;
  entry_type: ReservationEntryType;
  source: ReservationSource;
  status: ReservationStatus;
  booking_ref: string | null;
  salon_code?: string | null;
  salon_name?: string | null;
  barber_code?: string | null;
  barber_name?: string | null;
  service_id: string | null;
  service_code?: string | null;
  service_name: string | null;
  price_inr: number | null;
  duration_minutes: number | null;
  customer_code?: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  block_reason: string | null;
  notes: string | null;
  start_at: string;
  end_at: string;
  cancelled_at: string | null;
  archived_at?: string | null;
  created_at: string;
}

export interface ReservationDetailsViewRow {
  booking_id: string | null;
  booking_reference: string | null;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  salon_id: string;
  salon_name: string;
  barber_id: string;
  barber_name: string;
  service_id: string | null;
  service_name: string | null;
  booking_date: string;
  start_time: string;
  end_time: string;
  service_duration: number | null;
  service_amount: number | null;
  booking_status: ReservationStatus;
  booking_source: ReservationSource;
  created_date: string;
  entry_type: ReservationEntryType;
  block_reason: string | null;
  notes: string | null;
  start_at: string;
  end_at: string;
  cancelled_at: string | null;
  archived_at?: string | null;
  created_at: string;
}

export interface OwnerSalonBundle {
  owner_code?: string;
  salon: Salon;
  barber: Barber | null;
  opening_hours: OpeningHour[];
  services: Service[];
}

export type BookingSubmitResult =
  | {
      ok: true;
      idempotent_replay: boolean;
      booking: ConfirmedBooking;
    }
  | {
      ok: false;
      code: 'SLOT_UNAVAILABLE' | 'VALIDATION_ERROR' | 'SERVICE_NOT_FOUND' | 'SALON_NOT_FOUND' | 'BARBER_UNAVAILABLE' | 'INVALID_INPUT' | 'NETWORK_ERROR';
      field?: 'customer_name' | 'customer_phone' | 'start_at';
      message: string;
      latest_slots?: TimeSlot[];
    };

export type ApiResult<T> =
  | ({ ok: true } & T)
  | { ok: false; code: string; field?: string; message: string };
