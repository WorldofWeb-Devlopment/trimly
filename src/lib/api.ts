import { getSupabaseClient } from './supabase';
import { isSupabaseConfigured } from './config';
import type {
  ApiResult,
  AvailabilityResult,
  BookingSubmitResult,
  OpeningHour,
  OwnerReservation,
  OwnerSalonBundle,
  SalonPublicPayload,
  Service,
  TimeSlot,
} from '../types/trimly';

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return err.message;
  }
  return fallback;
}

export async function fetchSalonPublic(slug?: string): Promise<ApiResult<SalonPublicPayload>> {
  if (!isSupabaseConfigured) {
    return { ok: false, code: 'NOT_CONFIGURED', message: 'Supabase credentials are not configured.' };
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_salon_public', {
    p_slug: slug?.trim() || null,
  });

  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to load salon details.') };
  }
  if (!data?.ok) {
    return {
      ok: false,
      code: data?.code ?? 'SALON_NOT_FOUND',
      message: data?.message ?? 'Salon not found.',
    };
  }
  return {
    ok: true,
    salon: data.salon,
    barber: data.barber,
    opening_hours: data.opening_hours ?? [],
    services: data.services ?? [],
  };
}

export async function fetchAvailableSlots(
  salonSlug: string,
  serviceId: string,
  date: string,
): Promise<ApiResult<AvailabilityResult>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_available_slots', {
    p_salon_slug: salonSlug,
    p_service_id: serviceId,
    p_date: date,
  });

  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to load available slots.') };
  }
  if (!data?.ok) {
    return {
      ok: false,
      code: data?.code ?? 'UNKNOWN',
      message: data?.message ?? 'Could not fetch availability.',
    };
  }
  return {
    ok: true,
    date: data.date,
    is_open: Boolean(data.is_open),
    open_time: data.open_time,
    close_time: data.close_time,
    reason: data.reason ?? null,
    slots: (data.slots ?? []) as TimeSlot[],
  };
}

export interface GuestBookingInput {
  salonSlug: string;
  serviceId: string;
  startAt: string;
  customerName: string;
  customerPhone: string;
  idempotencyKey: string;
  notes?: string;
}

export async function submitGuestBooking(input: GuestBookingInput): Promise<BookingSubmitResult> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('create_guest_booking', {
    p_salon_slug: input.salonSlug,
    p_service_id: input.serviceId,
    p_start_at: input.startAt,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_idempotency_key: input.idempotencyKey,
    p_notes: input.notes?.trim() || null,
  });

  if (error) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: extractErrorMessage(error, 'Network issue while confirming. Please retry—we will not double-book you.'),
    };
  }

  if (data?.ok) {
    return {
      ok: true,
      idempotent_replay: Boolean(data.idempotent_replay),
      booking: data.booking,
    };
  }

  return {
    ok: false,
    code: data?.code ?? 'INVALID_INPUT',
    field: data?.field,
    message: data?.message ?? 'Could not complete your booking.',
    latest_slots: data?.latest_slots as TimeSlot[] | undefined,
  };
}

/* ---------------- Owner Auth & Operations ---------------- */

export async function signInOwner(email: string, password: string): Promise<ApiResult<{ userId: string; email: string }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) {
    return {
      ok: false,
      code: 'AUTH_ERROR',
      message: error?.message ?? 'Invalid email or password.',
    };
  }
  return { ok: true, userId: data.user.id, email: data.user.email ?? email.trim() };
}

export async function signOutOwner(): Promise<void> {
  if (!isSupabaseConfigured) return;
  const supabase = getSupabaseClient();
  await supabase.auth.signOut();
}

export async function fetchOwnerSalons(): Promise<ApiResult<{ salons: OwnerSalonBundle[] }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_get_my_salons');
  if (error) {
    return {
      ok: false,
      code: error.code === '42501' ? 'FORBIDDEN' : 'NETWORK_ERROR',
      message:
        error.code === '42501'
          ? 'This account does not have owner access. Ask your administrator to link it in salon_owners.'
          : extractErrorMessage(error, 'Unable to load salon account.'),
    };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'UNKNOWN', message: data?.message ?? 'Unable to load salon.' };
  }
  return { ok: true, salons: (data.salons ?? []) as OwnerSalonBundle[] };
}

export async function fetchOwnerDashboard(
  salonId: string,
  date: string,
): Promise<ApiResult<{ date: string; reservations: OwnerReservation[] }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_get_dashboard', {
    p_salon_id: salonId,
    p_date: date,
  });
  if (error) {
    return {
      ok: false,
      code: error.code === '42501' ? 'FORBIDDEN' : 'NETWORK_ERROR',
      message: extractErrorMessage(error, 'Unable to load schedule.'),
    };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'UNKNOWN', message: data?.message ?? 'Unable to load schedule.' };
  }
  return {
    ok: true,
    date: data.date,
    reservations: (data.reservations ?? []) as OwnerReservation[],
  };
}

export async function searchOwnerReservations(
  salonId: string,
  query: string,
  limit = 50,
): Promise<ApiResult<{ query: string; reservations: OwnerReservation[] }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_search_reservations', {
    p_salon_id: salonId,
    p_query: query,
    p_limit: limit,
  });
  if (error) {
    return {
      ok: false,
      code: error.code === '42501' ? 'FORBIDDEN' : 'NETWORK_ERROR',
      message: extractErrorMessage(error, 'Unable to search bookings.'),
    };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'UNKNOWN', message: data?.message ?? 'Unable to search bookings.' };
  }
  return {
    ok: true,
    query: data.query ?? query,
    reservations: (data.reservations ?? []) as OwnerReservation[],
  };
}

export async function createOwnerBooking(input: {
  salonId: string;
  serviceId: string;
  startAt: string;
  customerName: string;
  customerPhone: string;
  source: 'walk_in' | 'phone';
  notes?: string;
  idempotencyKey?: string;
}): Promise<ApiResult<{ reservation: OwnerReservation }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_create_booking', {
    p_salon_id: input.salonId,
    p_service_id: input.serviceId,
    p_start_at: input.startAt,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_source: input.source,
    p_notes: input.notes?.trim() || null,
    p_idempotency_key: input.idempotencyKey ?? null,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to add booking.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'VALIDATION_ERROR', field: data?.field, message: data?.message ?? 'Could not add booking.' };
  }
  return { ok: true, reservation: data.reservation as OwnerReservation };
}

export async function createOwnerBlock(input: {
  salonId: string;
  startAt: string;
  endAt: string;
  reason?: string;
  idempotencyKey?: string;
}): Promise<ApiResult<{ reservation: OwnerReservation }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_create_block', {
    p_salon_id: input.salonId,
    p_start_at: input.startAt,
    p_end_at: input.endAt,
    p_reason: input.reason?.trim() || null,
    p_idempotency_key: input.idempotencyKey ?? null,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to block time.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'VALIDATION_ERROR', message: data?.message ?? 'Could not block time.' };
  }
  return { ok: true, reservation: data.reservation as OwnerReservation };
}

export async function updateReservationStatus(
  reservationId: string,
  status: 'completed' | 'cancelled' | 'removed',
): Promise<ApiResult<{ id: string; status: string }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_update_reservation_status', {
    p_reservation_id: reservationId,
    p_status: status,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to update status.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'UNKNOWN', message: data?.message ?? 'Could not update status.' };
  }
  return { ok: true, id: data.id, status: data.status };
}

export async function rescheduleBooking(
  reservationId: string,
  newStartAt: string,
): Promise<ApiResult<{ id: string; booking_code?: string; start_at: string; end_at: string }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_reschedule_booking', {
    p_reservation_id: reservationId,
    p_new_start_at: newStartAt,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to reschedule booking.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'SLOT_UNAVAILABLE', message: data?.message ?? 'Could not reschedule booking.' };
  }
  return { ok: true, id: data.id, booking_code: data.booking_code, start_at: data.start_at, end_at: data.end_at };
}

export async function rebookBooking(
  reservationId: string,
  newStartAt: string,
  idempotencyKey?: string,
): Promise<ApiResult<{ id: string; booking_code?: string; booking_ref?: string; start_at: string; end_at: string }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_rebook_booking', {
    p_reservation_id: reservationId,
    p_new_start_at: newStartAt,
    p_idempotency_key: idempotencyKey ?? null,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to rebook appointment.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'SLOT_UNAVAILABLE', message: data?.message ?? 'Could not rebook appointment.' };
  }
  return {
    ok: true,
    id: data.id,
    booking_code: data.booking_code,
    booking_ref: data.booking_ref,
    start_at: data.start_at,
    end_at: data.end_at,
  };
}

export async function archiveBooking(
  reservationId: string,
): Promise<ApiResult<{ id: string; booking_code?: string; archived_at: string }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_archive_booking', {
    p_reservation_id: reservationId,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to archive booking.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'INVALID_STATE', message: data?.message ?? 'Could not archive booking.' };
  }
  return { ok: true, id: data.id, booking_code: data.booking_code, archived_at: data.archived_at };
}

export async function restoreBooking(
  reservationId: string,
): Promise<ApiResult<{ id: string; booking_code?: string; status: string }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_restore_booking', {
    p_reservation_id: reservationId,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to restore booking.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'INVALID_STATE', message: data?.message ?? 'Could not restore booking.' };
  }
  return { ok: true, id: data.id, booking_code: data.booking_code, status: data.status };
}

export async function deleteBookingPermanently(
  reservationId: string,
): Promise<ApiResult<{ id: string; booking_code?: string }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_delete_booking_permanently', {
    p_reservation_id: reservationId,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to delete booking.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'INVALID_STATE', message: data?.message ?? 'Could not delete booking.' };
  }
  return { ok: true, id: data.id, booking_code: data.booking_code };
}

export async function upsertService(input: {
  salonId: string;
  serviceId: string | null;
  name: string;
  description: string;
  price_inr: number;
  duration_minutes: number;
  is_published: boolean;
  is_active?: boolean;
  sort_order?: number;
}): Promise<ApiResult<{ service: Service }>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_upsert_service', {
    p_salon_id: input.salonId,
    p_service_id: input.serviceId,
    p_name: input.name,
    p_description: input.description,
    p_price_inr: input.price_inr,
    p_duration_minutes: input.duration_minutes,
    p_is_published: input.is_published,
    p_is_active: input.is_active ?? true,
    p_sort_order: input.sort_order ?? 0,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to save service.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'VALIDATION_ERROR', message: data?.message ?? 'Could not save service.' };
  }
  return { ok: true, service: data.service as Service };
}

export async function updateOpeningHours(
  salonId: string,
  hours: OpeningHour[],
): Promise<ApiResult<object>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_update_opening_hours', {
    p_salon_id: salonId,
    p_hours: hours,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to save opening hours.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'VALIDATION_ERROR', message: data?.message ?? 'Could not save hours.' };
  }
  return { ok: true };
}

export async function updateSalonDetails(input: {
  salonId: string;
  name: string;
  tagline: string;
  address: string;
  city: string;
  landmark: string;
  phone: string;
  directions_url: string;
  slot_interval_minutes: 15 | 20 | 30 | 60;
  booking_lead_minutes: number;
  booking_horizon_days: number;
  barber_name: string;
  barber_bio: string;
}): Promise<ApiResult<object>> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('owner_update_salon_details', {
    p_salon_id: input.salonId,
    p_name: input.name,
    p_tagline: input.tagline,
    p_address: input.address,
    p_city: input.city,
    p_landmark: input.landmark,
    p_phone: input.phone,
    p_directions_url: input.directions_url,
    p_slot_interval_minutes: input.slot_interval_minutes,
    p_booking_lead_minutes: input.booking_lead_minutes,
    p_booking_horizon_days: input.booking_horizon_days,
    p_barber_name: input.barber_name,
    p_barber_bio: input.barber_bio,
  });
  if (error) {
    return { ok: false, code: 'NETWORK_ERROR', message: extractErrorMessage(error, 'Unable to save salon details.') };
  }
  if (!data?.ok) {
    return { ok: false, code: data?.code ?? 'VALIDATION_ERROR', message: data?.message ?? 'Could not save salon details.' };
  }
  return { ok: true };
}
