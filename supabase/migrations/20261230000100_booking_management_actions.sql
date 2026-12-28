-- ============================================================================
-- Trimly Incremental Migration: Complete Owner Booking Management
-- File: 20261230000100_booking_management_actions.sql
--
-- Safe to run on an existing live Supabase PostgreSQL database and safe to re-run.
-- - Atomic: wrapped in BEGIN ... COMMIT.
-- - Non-destructive: preserves all existing tables, UUIDs, business IDs,
--   auth.users, salon_owners, RLS policies, and existing records.
-- - Adds soft-delete `archived_at` column to `public.reservations`.
-- - Updates `public.reservation_details` view additively (appends `archived_at`).
-- - Adds owner-only RPCs for rescheduling, rebooking, archiving, restoring,
--   and permanently deleting archived bookings.
-- ============================================================================

BEGIN;

-- 1. Soft-delete column & partial index
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

CREATE INDEX IF NOT EXISTS reservations_salon_archived_idx
  ON public.reservations (salon_id, archived_at DESC)
  WHERE archived_at IS NOT NULL;

-- 2. Update `public.reservation_details` view additively (appends `archived_at`)
CREATE OR REPLACE VIEW public.reservation_details
WITH (security_invoker = true)
AS
SELECT
  r.booking_code                                                       AS booking_id,
  r.booking_ref                                                        AS booking_reference,
  COALESCE(r.customer_code, c.customer_code)                           AS customer_id,
  r.customer_name                                                      AS customer_name,
  r.customer_phone                                                     AS customer_phone,
  s.salon_code                                                         AS salon_id,
  s.name                                                               AS salon_name,
  b.barber_code                                                        AS barber_id,
  b.name                                                               AS barber_name,
  sv.service_code                                                      AS service_id,
  r.service_name_snapshot                                              AS service_name,
  (r.start_at AT TIME ZONE s.timezone)::date                           AS booking_date,
  to_char(r.start_at AT TIME ZONE s.timezone, 'FMHH12:MI AM')          AS start_time,
  to_char(r.end_at AT TIME ZONE s.timezone, 'FMHH12:MI AM')            AS end_time,
  r.service_duration_minutes_snapshot                                  AS service_duration,
  r.service_price_inr_snapshot                                         AS service_amount,
  r.status                                                             AS booking_status,
  r.source                                                             AS booking_source,
  (r.created_at AT TIME ZONE s.timezone)::date                         AS created_date,
  r.entry_type                                                         AS entry_type,
  r.block_reason                                                       AS block_reason,
  r.notes                                                              AS notes,
  r.start_at                                                           AS start_at,
  r.end_at                                                             AS end_at,
  r.cancelled_at                                                       AS cancelled_at,
  r.created_at                                                         AS created_at,
  r.id                                                                 AS reservation_uuid,
  r.salon_id                                                           AS salon_uuid,
  r.archived_at                                                        AS archived_at
FROM public.reservations r
INNER JOIN public.salons s   ON s.id = r.salon_id
INNER JOIN public.barbers b  ON b.id = r.barber_id
LEFT JOIN public.services sv ON sv.id = r.service_id
LEFT JOIN public.customers c ON c.id = r.customer_id;

REVOKE ALL ON public.reservation_details FROM PUBLIC, anon;
GRANT SELECT ON public.reservation_details TO authenticated;

-- 3. Update `owner_get_dashboard` to include `archived_at`
CREATE OR REPLACE FUNCTION public.owner_get_dashboard(
  p_salon_id uuid,
  p_date date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_salon public.salons%ROWTYPE;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_items jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_salon_owner(p_salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_salon FROM public.salons WHERE id = p_salon_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SALON_NOT_FOUND', 'message', 'Salon not found.');
  END IF;

  v_day_start := (p_date::timestamp) AT TIME ZONE v_salon.timezone;
  v_day_end := ((p_date + 1)::timestamp) AT TIME ZONE v_salon.timezone;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'booking_code', r.booking_code,
        'entry_type', r.entry_type,
        'source', r.source,
        'status', r.status,
        'booking_ref', r.booking_ref,
        'salon_code', s.salon_code,
        'salon_name', s.name,
        'barber_code', b.barber_code,
        'barber_name', b.name,
        'service_id', r.service_id,
        'service_code', sv.service_code,
        'service_name', r.service_name_snapshot,
        'price_inr', r.service_price_inr_snapshot,
        'duration_minutes', r.service_duration_minutes_snapshot,
        'customer_code', COALESCE(r.customer_code, c.customer_code),
        'customer_name', r.customer_name,
        'customer_phone', r.customer_phone,
        'block_reason', r.block_reason,
        'notes', r.notes,
        'start_at', r.start_at,
        'end_at', r.end_at,
        'cancelled_at', r.cancelled_at,
        'archived_at', r.archived_at,
        'created_at', r.created_at
      )
      ORDER BY r.start_at ASC, r.created_at ASC
    ),
    '[]'::jsonb
  ) INTO v_items
  FROM public.reservations r
  INNER JOIN public.salons s   ON s.id = r.salon_id
  INNER JOIN public.barbers b  ON b.id = r.barber_id
  LEFT JOIN public.services sv ON sv.id = r.service_id
  LEFT JOIN public.customers c ON c.id = r.customer_id
  WHERE r.salon_id = v_salon.id
    AND tstzrange(r.start_at, r.end_at, '[)') && tstzrange(v_day_start, v_day_end, '[)');

  RETURN jsonb_build_object('ok', true, 'date', p_date, 'reservations', v_items);
END;
$$;

-- 4. Update `owner_search_reservations` to include `archived_at`
CREATE OR REPLACE FUNCTION public.owner_search_reservations(
  p_salon_id uuid,
  p_query text,
  p_limit integer DEFAULT 50
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_q text;
  v_digits text;
  v_cap integer;
  v_items jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_salon_owner(p_salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  v_q := btrim(COALESCE(p_query, ''));
  IF char_length(v_q) < 2 THEN
    RETURN jsonb_build_object('ok', true, 'query', v_q, 'reservations', '[]'::jsonb);
  END IF;

  v_digits := regexp_replace(v_q, '[^0-9]', '', 'g');
  v_cap := GREATEST(1, LEAST(100, COALESCE(p_limit, 50)));

  SELECT COALESCE(
    jsonb_agg(row_data ORDER BY start_at DESC, created_at DESC),
    '[]'::jsonb
  ) INTO v_items
  FROM (
    SELECT
      r.start_at,
      r.created_at,
      jsonb_build_object(
        'id', r.id,
        'booking_code', r.booking_code,
        'entry_type', r.entry_type,
        'source', r.source,
        'status', r.status,
        'booking_ref', r.booking_ref,
        'salon_code', s.salon_code,
        'salon_name', s.name,
        'barber_code', b.barber_code,
        'barber_name', b.name,
        'service_id', r.service_id,
        'service_code', sv.service_code,
        'service_name', r.service_name_snapshot,
        'price_inr', r.service_price_inr_snapshot,
        'duration_minutes', r.service_duration_minutes_snapshot,
        'customer_code', COALESCE(r.customer_code, c.customer_code),
        'customer_name', r.customer_name,
        'customer_phone', r.customer_phone,
        'block_reason', r.block_reason,
        'notes', r.notes,
        'start_at', r.start_at,
        'end_at', r.end_at,
        'cancelled_at', r.cancelled_at,
        'archived_at', r.archived_at,
        'created_at', r.created_at
      ) AS row_data
    FROM public.reservations r
    INNER JOIN public.salons s   ON s.id = r.salon_id
    INNER JOIN public.barbers b  ON b.id = r.barber_id
    LEFT JOIN public.services sv ON sv.id = r.service_id
    LEFT JOIN public.customers c ON c.id = r.customer_id
    WHERE r.salon_id = p_salon_id
      AND r.entry_type = 'booking'
      AND (
        r.booking_code ILIKE '%' || v_q || '%'
        OR r.booking_ref ILIKE '%' || v_q || '%'
        OR r.customer_name ILIKE '%' || v_q || '%'
        OR COALESCE(r.customer_code, c.customer_code, '') ILIKE '%' || v_q || '%'
        OR (
          length(v_digits) >= 4
          AND regexp_replace(COALESCE(r.customer_phone, ''), '[^0-9]', '', 'g') LIKE '%' || v_digits || '%'
        )
      )
    ORDER BY r.start_at DESC, r.created_at DESC
    LIMIT v_cap
  ) matched;

  RETURN jsonb_build_object('ok', true, 'query', v_q, 'reservations', v_items);
END;
$$;

-- 5. Owner RPC: Reschedule a confirmed booking (overlap-protected by GiST constraint)
CREATE OR REPLACE FUNCTION public.owner_reschedule_booking(
  p_reservation_id uuid,
  p_new_start_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.reservations%ROWTYPE;
  v_new_end_at timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM public.reservations WHERE id = p_reservation_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Booking not found.');
  END IF;

  IF NOT public.is_salon_owner(v_row.salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  IF v_row.entry_type <> 'booking' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Only bookings can be rescheduled.');
  END IF;

  IF v_row.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_STATE', 'message', 'Restore this booking before rescheduling.');
  END IF;

  IF v_row.status <> 'confirmed' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_STATE', 'message', 'Only confirmed bookings can be rescheduled.');
  END IF;

  IF p_new_start_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Please choose a new date and start time.');
  END IF;

  v_new_end_at := p_new_start_at + make_interval(mins => v_row.service_duration_minutes_snapshot);

  IF p_new_start_at = v_row.start_at AND v_new_end_at = v_row.end_at THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Choose a different time slot than the current booking.');
  END IF;

  BEGIN
    UPDATE public.reservations
    SET
      start_at = p_new_start_at,
      end_at = v_new_end_at
    WHERE id = v_row.id
    RETURNING * INTO v_row;
  EXCEPTION
    WHEN exclusion_violation THEN
      RETURN jsonb_build_object(
        'ok', false,
        'code', 'SLOT_UNAVAILABLE',
        'message', 'That time overlaps another booking or blocked window. Choose a different time.'
      );
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'booking_code', v_row.booking_code,
    'start_at', v_row.start_at,
    'end_at', v_row.end_at
  );
END;
$$;

-- 6. Owner RPC: Rebook a cancelled booking into a new slot (keeps original cancelled record intact)
CREATE OR REPLACE FUNCTION public.owner_rebook_booking(
  p_reservation_id uuid,
  p_new_start_at timestamptz,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orig public.reservations%ROWTYPE;
  v_existing public.reservations%ROWTYPE;
  v_inserted public.reservations%ROWTYPE;
  v_clean_key text;
  v_new_end_at timestamptz;
  v_ref text;
  v_attempts integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_orig FROM public.reservations WHERE id = p_reservation_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Original booking not found.');
  END IF;

  IF NOT public.is_salon_owner(v_orig.salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  IF v_orig.entry_type <> 'booking' OR v_orig.status <> 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_STATE', 'message', 'Only cancelled bookings can be rebooked.');
  END IF;

  IF p_new_start_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Please choose a new date and start time.');
  END IF;

  v_clean_key := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  IF v_clean_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.reservations
    WHERE salon_id = v_orig.salon_id AND idempotency_key = v_clean_key AND entry_type = 'booking';
    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok', true,
        'idempotent_replay', true,
        'id', v_existing.id,
        'booking_code', v_existing.booking_code,
        'booking_ref', v_existing.booking_ref,
        'start_at', v_existing.start_at,
        'end_at', v_existing.end_at
      );
    END IF;
  END IF;

  v_new_end_at := p_new_start_at + make_interval(mins => v_orig.service_duration_minutes_snapshot);

  LOOP
    v_attempts := v_attempts + 1;
    v_ref := public.generate_booking_ref();

    BEGIN
      INSERT INTO public.reservations (
        salon_id, barber_id, entry_type, source, status, booking_ref,
        idempotency_key, service_id, service_name_snapshot,
        service_price_inr_snapshot, service_duration_minutes_snapshot,
        customer_name, customer_phone, notes, start_at, end_at, created_by
      )
      VALUES (
        v_orig.salon_id, v_orig.barber_id, 'booking',
        CASE WHEN v_orig.source IN ('online', 'walk_in', 'phone') THEN v_orig.source ELSE 'phone' END,
        'confirmed', v_ref, v_clean_key, v_orig.service_id,
        v_orig.service_name_snapshot, v_orig.service_price_inr_snapshot,
        v_orig.service_duration_minutes_snapshot,
        v_orig.customer_name, v_orig.customer_phone, v_orig.notes,
        p_new_start_at, v_new_end_at, auth.uid()
      )
      RETURNING * INTO v_inserted;
      EXIT;
    EXCEPTION
      WHEN exclusion_violation THEN
        RETURN jsonb_build_object(
          'ok', false,
          'code', 'SLOT_UNAVAILABLE',
          'message', 'That time overlaps an existing booking or blocked window. Choose another time.'
        );
      WHEN unique_violation THEN
        IF v_clean_key IS NOT NULL THEN
          SELECT * INTO v_existing
          FROM public.reservations
          WHERE salon_id = v_orig.salon_id AND idempotency_key = v_clean_key AND entry_type = 'booking';
          IF FOUND THEN
            RETURN jsonb_build_object(
              'ok', true,
              'idempotent_replay', true,
              'id', v_existing.id,
              'booking_code', v_existing.booking_code,
              'booking_ref', v_existing.booking_ref,
              'start_at', v_existing.start_at,
              'end_at', v_existing.end_at
            );
          END IF;
        END IF;
        IF v_attempts >= 5 THEN
          RAISE;
        END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'idempotent_replay', false,
    'id', v_inserted.id,
    'booking_code', v_inserted.booking_code,
    'booking_ref', v_inserted.booking_ref,
    'start_at', v_inserted.start_at,
    'end_at', v_inserted.end_at
  );
END;
$$;

-- 7. Owner RPC: Archive a completed or cancelled booking (soft delete; retains revenue history)
CREATE OR REPLACE FUNCTION public.owner_archive_booking(
  p_reservation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.reservations%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM public.reservations WHERE id = p_reservation_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Booking not found.');
  END IF;

  IF NOT public.is_salon_owner(v_row.salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  IF v_row.entry_type <> 'booking' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Only bookings can be archived.');
  END IF;

  IF v_row.status NOT IN ('completed', 'cancelled') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_STATE', 'message', 'Complete or cancel a confirmed booking before archiving it.');
  END IF;

  IF v_row.archived_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'id', v_row.id, 'archived_at', v_row.archived_at);
  END IF;

  UPDATE public.reservations
  SET archived_at = now()
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'booking_code', v_row.booking_code,
    'status', v_row.status,
    'archived_at', v_row.archived_at
  );
END;
$$;

-- 8. Owner RPC: Restore an archived booking back to the active schedule
CREATE OR REPLACE FUNCTION public.owner_restore_booking(
  p_reservation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.reservations%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM public.reservations WHERE id = p_reservation_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Booking not found.');
  END IF;

  IF NOT public.is_salon_owner(v_row.salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  IF v_row.entry_type <> 'booking' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Only bookings can be restored.');
  END IF;

  IF v_row.archived_at IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status, 'archived_at', NULL);
  END IF;

  UPDATE public.reservations
  SET archived_at = NULL
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'booking_code', v_row.booking_code,
    'status', v_row.status,
    'archived_at', v_row.archived_at
  );
END;
$$;

-- 9. Owner RPC: Permanently delete an ARCHIVED booking (owner-only, explicit safeguard)
CREATE OR REPLACE FUNCTION public.owner_delete_booking_permanently(
  p_reservation_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.reservations%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM public.reservations WHERE id = p_reservation_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Booking not found.');
  END IF;

  IF NOT public.is_salon_owner(v_row.salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  IF v_row.entry_type <> 'booking' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Only bookings can be deleted here.');
  END IF;

  IF v_row.archived_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_STATE', 'message', 'Archive this booking first before permanently deleting it.');
  END IF;

  DELETE FROM public.reservations WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'booking_code', v_row.booking_code
  );
END;
$$;

-- 10. Strict permissions (owner RPCs never granted to PUBLIC or anon)
REVOKE ALL ON FUNCTION public.owner_get_dashboard(uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.owner_search_reservations(uuid, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.owner_reschedule_booking(uuid, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.owner_rebook_booking(uuid, timestamptz, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.owner_archive_booking(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.owner_restore_booking(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.owner_delete_booking_permanently(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.owner_get_dashboard(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_search_reservations(uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_reschedule_booking(uuid, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_rebook_booking(uuid, timestamptz, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_archive_booking(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_restore_booking(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_delete_booking_permanently(uuid) TO authenticated;

COMMIT;
