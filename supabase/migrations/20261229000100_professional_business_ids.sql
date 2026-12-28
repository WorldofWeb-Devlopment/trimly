-- Trimly incremental migration: Professional human-readable business IDs
-- File: 20261229000100_professional_business_ids.sql
--
-- Safe to run on an existing live Supabase PostgreSQL database and safe to re-run.
-- - Preserves all existing UUID primary keys, foreign keys, RLS policies, and data.
-- - Does NOT modify or delete existing records or UUID values.
-- - Adds sequential business code columns with zero-padded 4+ digit formatting
--   (supports numbers beyond 9999 without truncation).
-- - Adds an RLS-protected `public.customers` table so repeat customers keep a
--   consistent TRM-CUS-XXXX identity scoped per salon.
-- - Adds the `public.reservation_details` view using `security_invoker = true`.
-- - Updates RPC return payloads additively (no breaking signature changes).

-- ============================================================================
-- 1. Formatting helper (supports >= 4 digits, never truncates past 9999)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.format_business_code(p_prefix text, p_num bigint)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_prefix || '-' ||
    CASE
      WHEN p_num < 10000 THEN lpad(p_num::text, 4, '0')
      ELSE p_num::text
    END;
$$;

-- ============================================================================
-- 2. Sequences (non-transactional -> safe & duplicate-free under concurrency)
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS public.seq_salon_code    AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.seq_barber_code   AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.seq_owner_code    AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.seq_customer_code AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.seq_service_code  AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS public.seq_booking_code  AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;

-- ============================================================================
-- 3. Customers table (additive, per-salon identity, strictly owner-private)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES public.salons(id) ON DELETE CASCADE,
  customer_code text NOT NULL DEFAULT public.format_business_code('TRM-CUS', nextval('public.seq_customer_code')),
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 80),
  phone text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 10 AND 24),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customers_customer_code_unique UNIQUE (customer_code),
  CONSTRAINT customers_customer_code_format CHECK (customer_code ~ '^TRM-CUS-[0-9]{4,}$'),
  CONSTRAINT customers_salon_phone_unique UNIQUE (salon_id, phone)
);

CREATE INDEX IF NOT EXISTS customers_salon_code_idx
  ON public.customers (salon_id, customer_code);

CREATE INDEX IF NOT EXISTS customers_salon_name_idx
  ON public.customers (salon_id, lower(full_name));

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

-- Strict privacy: no public policies on customers. Owners see only their own salon.
DROP POLICY IF EXISTS customers_owner_read ON public.customers;
CREATE POLICY customers_owner_read ON public.customers
  FOR SELECT
  USING (public.is_salon_owner(salon_id));

DROP POLICY IF EXISTS customers_owner_write ON public.customers;
CREATE POLICY customers_owner_write ON public.customers
  FOR UPDATE
  USING (public.is_salon_owner(salon_id))
  WITH CHECK (public.is_salon_owner(salon_id));

-- ============================================================================
-- 4. Add business code columns (preserving all existing UUID keys & data)
-- ============================================================================
ALTER TABLE public.salons       ADD COLUMN IF NOT EXISTS salon_code    text;
ALTER TABLE public.barbers      ADD COLUMN IF NOT EXISTS barber_code   text;
ALTER TABLE public.salon_owners ADD COLUMN IF NOT EXISTS owner_code    text;
ALTER TABLE public.services     ADD COLUMN IF NOT EXISTS service_code  text;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS booking_code  text;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS customer_id   uuid;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS customer_code text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reservations_customer_id_fkey'
      AND conrelid = 'public.reservations'::regclass
  ) THEN
    ALTER TABLE public.reservations
      ADD CONSTRAINT reservations_customer_id_fkey
      FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ============================================================================
-- 5. Sync helper & idempotent backfill for existing records
--    (Assigns codes ONLY where NULL, never overwrites existing codes)
-- ============================================================================
DO $$
DECLARE
  v_rec record;
  v_max bigint;
  v_owner_code text;
  v_cust_id uuid;
  v_cust_code text;
BEGIN
  -- 5a. Salons
  SELECT COALESCE(MAX((regexp_match(salon_code, '^TRM-SAL-([0-9]+)$'))[1]::bigint), 0)
    INTO v_max
    FROM public.salons;
  PERFORM setval('public.seq_salon_code', GREATEST(v_max, 1), v_max > 0);

  FOR v_rec IN
    SELECT id FROM public.salons
    WHERE salon_code IS NULL
    ORDER BY created_at ASC, id ASC
  LOOP
    UPDATE public.salons
      SET salon_code = public.format_business_code('TRM-SAL', nextval('public.seq_salon_code'))
      WHERE id = v_rec.id;
  END LOOP;

  -- 5b. Barbers
  SELECT COALESCE(MAX((regexp_match(barber_code, '^TRM-BAR-([0-9]+)$'))[1]::bigint), 0)
    INTO v_max
    FROM public.barbers;
  PERFORM setval('public.seq_barber_code', GREATEST(v_max, 1), v_max > 0);

  FOR v_rec IN
    SELECT id FROM public.barbers
    WHERE barber_code IS NULL
    ORDER BY created_at ASC, id ASC
  LOOP
    UPDATE public.barbers
      SET barber_code = public.format_business_code('TRM-BAR', nextval('public.seq_barber_code'))
      WHERE id = v_rec.id;
  END LOOP;

  -- 5c. Salon owners (consistent owner_code per auth user_id)
  SELECT COALESCE(MAX((regexp_match(owner_code, '^TRM-OWN-([0-9]+)$'))[1]::bigint), 0)
    INTO v_max
    FROM public.salon_owners;
  PERFORM setval('public.seq_owner_code', GREATEST(v_max, 1), v_max > 0);

  FOR v_rec IN
    SELECT user_id, salon_id
    FROM public.salon_owners
    WHERE owner_code IS NULL
    ORDER BY created_at ASC, user_id ASC, salon_id ASC
  LOOP
    SELECT owner_code INTO v_owner_code
    FROM public.salon_owners
    WHERE user_id = v_rec.user_id
      AND owner_code IS NOT NULL
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_owner_code IS NULL THEN
      v_owner_code := public.format_business_code('TRM-OWN', nextval('public.seq_owner_code'));
    END IF;

    UPDATE public.salon_owners
      SET owner_code = v_owner_code
      WHERE user_id = v_rec.user_id
        AND salon_id = v_rec.salon_id;
  END LOOP;

  -- 5d. Services
  SELECT COALESCE(MAX((regexp_match(service_code, '^TRM-SRV-([0-9]+)$'))[1]::bigint), 0)
    INTO v_max
    FROM public.services;
  PERFORM setval('public.seq_service_code', GREATEST(v_max, 1), v_max > 0);

  FOR v_rec IN
    SELECT id FROM public.services
    WHERE service_code IS NULL
    ORDER BY created_at ASC, id ASC
  LOOP
    UPDATE public.services
      SET service_code = public.format_business_code('TRM-SRV', nextval('public.seq_service_code'))
      WHERE id = v_rec.id;
  END LOOP;

  -- 5e. Customers (derived safely from existing booking reservations per salon + phone)
  SELECT COALESCE(MAX((regexp_match(customer_code, '^TRM-CUS-([0-9]+)$'))[1]::bigint), 0)
    INTO v_max
    FROM public.customers;
  PERFORM setval('public.seq_customer_code', GREATEST(v_max, 1), v_max > 0);

  FOR v_rec IN
    SELECT DISTINCT ON (r.salon_id, r.customer_phone)
      r.salon_id,
      r.customer_phone,
      r.customer_name,
      r.created_at
    FROM public.reservations r
    WHERE r.entry_type = 'booking'
      AND r.customer_phone IS NOT NULL
      AND r.customer_name IS NOT NULL
    ORDER BY r.salon_id, r.customer_phone, r.created_at ASC, r.id ASC
  LOOP
    SELECT id, customer_code INTO v_cust_id, v_cust_code
    FROM public.customers
    WHERE salon_id = v_rec.salon_id
      AND phone = v_rec.customer_phone;

    IF v_cust_id IS NULL THEN
      INSERT INTO public.customers (salon_id, full_name, phone, customer_code)
      VALUES (
        v_rec.salon_id,
        left(btrim(v_rec.customer_name), 80),
        v_rec.customer_phone,
        public.format_business_code('TRM-CUS', nextval('public.seq_customer_code'))
      )
      ON CONFLICT (salon_id, phone) DO NOTHING
      RETURNING id, customer_code INTO v_cust_id, v_cust_code;

      IF v_cust_id IS NULL THEN
        SELECT id, customer_code INTO v_cust_id, v_cust_code
        FROM public.customers
        WHERE salon_id = v_rec.salon_id AND phone = v_rec.customer_phone;
      END IF;
    END IF;

    UPDATE public.reservations
      SET customer_id = COALESCE(customer_id, v_cust_id),
          customer_code = COALESCE(customer_code, v_cust_code)
      WHERE salon_id = v_rec.salon_id
        AND customer_phone = v_rec.customer_phone
        AND entry_type = 'booking'
        AND (customer_id IS NULL OR customer_code IS NULL);
  END LOOP;

  -- 5f. Booking codes on existing booking reservations (blocks stay NULL)
  SELECT COALESCE(MAX((regexp_match(booking_code, '^TRM-BKG-([0-9]+)$'))[1]::bigint), 0)
    INTO v_max
    FROM public.reservations;
  PERFORM setval('public.seq_booking_code', GREATEST(v_max, 1), v_max > 0);

  FOR v_rec IN
    SELECT id FROM public.reservations
    WHERE entry_type = 'booking'
      AND booking_code IS NULL
    ORDER BY created_at ASC, id ASC
  LOOP
    UPDATE public.reservations
      SET booking_code = public.format_business_code('TRM-BKG', nextval('public.seq_booking_code'))
      WHERE id = v_rec.id;
  END LOOP;
END $$;

-- ============================================================================
-- 6. Defaults, NOT NULL, format CHECKs, and UNIQUE constraints
-- ============================================================================
ALTER TABLE public.salons
  ALTER COLUMN salon_code SET DEFAULT public.format_business_code('TRM-SAL', nextval('public.seq_salon_code')),
  ALTER COLUMN salon_code SET NOT NULL;

ALTER TABLE public.barbers
  ALTER COLUMN barber_code SET DEFAULT public.format_business_code('TRM-BAR', nextval('public.seq_barber_code')),
  ALTER COLUMN barber_code SET NOT NULL;

ALTER TABLE public.salon_owners
  ALTER COLUMN owner_code SET DEFAULT public.format_business_code('TRM-OWN', nextval('public.seq_owner_code')),
  ALTER COLUMN owner_code SET NOT NULL;

ALTER TABLE public.services
  ALTER COLUMN service_code SET DEFAULT public.format_business_code('TRM-SRV', nextval('public.seq_service_code')),
  ALTER COLUMN service_code SET NOT NULL;

-- Note: booking_code is assigned by trigger trg_reservations_business_ids so
-- owner_block rows stay NULL while booking rows always receive TRM-BKG-XXXX.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'salons_salon_code_unique' AND conrelid = 'public.salons'::regclass) THEN
    ALTER TABLE public.salons ADD CONSTRAINT salons_salon_code_unique UNIQUE (salon_code);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'salons_salon_code_format' AND conrelid = 'public.salons'::regclass) THEN
    ALTER TABLE public.salons ADD CONSTRAINT salons_salon_code_format CHECK (salon_code ~ '^TRM-SAL-[0-9]{4,}$');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'barbers_barber_code_unique' AND conrelid = 'public.barbers'::regclass) THEN
    ALTER TABLE public.barbers ADD CONSTRAINT barbers_barber_code_unique UNIQUE (barber_code);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'barbers_barber_code_format' AND conrelid = 'public.barbers'::regclass) THEN
    ALTER TABLE public.barbers ADD CONSTRAINT barbers_barber_code_format CHECK (barber_code ~ '^TRM-BAR-[0-9]{4,}$');
  END IF;

  -- Unique per salon allows the same owner user_id to keep one consistent owner_code across salons.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'salon_owners_salon_owner_code_unique' AND conrelid = 'public.salon_owners'::regclass) THEN
    ALTER TABLE public.salon_owners ADD CONSTRAINT salon_owners_salon_owner_code_unique UNIQUE (salon_id, owner_code);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'salon_owners_owner_code_format' AND conrelid = 'public.salon_owners'::regclass) THEN
    ALTER TABLE public.salon_owners ADD CONSTRAINT salon_owners_owner_code_format CHECK (owner_code ~ '^TRM-OWN-[0-9]{4,}$');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'services_service_code_unique' AND conrelid = 'public.services'::regclass) THEN
    ALTER TABLE public.services ADD CONSTRAINT services_service_code_unique UNIQUE (service_code);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'services_service_code_format' AND conrelid = 'public.services'::regclass) THEN
    ALTER TABLE public.services ADD CONSTRAINT services_service_code_format CHECK (service_code ~ '^TRM-SRV-[0-9]{4,}$');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservations_booking_code_unique' AND conrelid = 'public.reservations'::regclass) THEN
    ALTER TABLE public.reservations ADD CONSTRAINT reservations_booking_code_unique UNIQUE (booking_code);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservations_booking_code_format' AND conrelid = 'public.reservations'::regclass) THEN
    ALTER TABLE public.reservations ADD CONSTRAINT reservations_booking_code_format
      CHECK (booking_code IS NULL OR booking_code ~ '^TRM-BKG-[0-9]{4,}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservations_booking_code_presence' AND conrelid = 'public.reservations'::regclass) THEN
    ALTER TABLE public.reservations ADD CONSTRAINT reservations_booking_code_presence
      CHECK (
        (entry_type = 'booking' AND booking_code IS NOT NULL)
        OR (entry_type = 'block' AND booking_code IS NULL)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS reservations_salon_booking_code_idx
  ON public.reservations (salon_id, booking_code)
  WHERE booking_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS reservations_salon_customer_idx
  ON public.reservations (salon_id, customer_id)
  WHERE customer_id IS NOT NULL;

-- ============================================================================
-- 7. Automatic business ID triggers (owner consistency & booking/customer IDs)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.assign_owner_business_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_code text;
BEGIN
  -- Reuse the same owner_code if this auth user already owns another salon
  SELECT owner_code INTO v_existing_code
  FROM public.salon_owners
  WHERE user_id = NEW.user_id
    AND owner_code IS NOT NULL
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_existing_code IS NOT NULL THEN
    NEW.owner_code := v_existing_code;
  ELSIF NEW.owner_code IS NULL OR btrim(NEW.owner_code) = '' THEN
    NEW.owner_code := public.format_business_code('TRM-OWN', nextval('public.seq_owner_code'));
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_salon_owners_business_code ON public.salon_owners;
CREATE TRIGGER trg_salon_owners_business_code
  BEFORE INSERT ON public.salon_owners
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_owner_business_code();

CREATE OR REPLACE FUNCTION public.assign_reservation_business_ids()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cust_id uuid;
  v_cust_code text;
BEGIN
  IF NEW.entry_type = 'block' THEN
    NEW.booking_code := NULL;
    NEW.customer_id := NULL;
    NEW.customer_code := NULL;
    RETURN NEW;
  END IF;

  -- Assign sequential TRM-BKG-XXXX for every booking
  IF NEW.booking_code IS NULL OR btrim(NEW.booking_code) = '' THEN
    NEW.booking_code := public.format_business_code('TRM-BKG', nextval('public.seq_booking_code'));
  END IF;

  -- Maintain consistent per-salon customer identity (TRM-CUS-XXXX)
  IF NEW.customer_phone IS NOT NULL AND btrim(NEW.customer_phone) <> '' THEN
    SELECT id, customer_code INTO v_cust_id, v_cust_code
    FROM public.customers
    WHERE salon_id = NEW.salon_id
      AND phone = NEW.customer_phone;

    IF v_cust_id IS NULL THEN
      INSERT INTO public.customers (salon_id, full_name, phone)
      VALUES (
        NEW.salon_id,
        left(btrim(COALESCE(NEW.customer_name, 'Guest')), 80),
        NEW.customer_phone
      )
      ON CONFLICT (salon_id, phone) DO NOTHING
      RETURNING id, customer_code INTO v_cust_id, v_cust_code;

      IF v_cust_id IS NULL THEN
        SELECT id, customer_code INTO v_cust_id, v_cust_code
        FROM public.customers
        WHERE salon_id = NEW.salon_id
          AND phone = NEW.customer_phone;
      END IF;
    END IF;

    NEW.customer_id := v_cust_id;
    NEW.customer_code := v_cust_code;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reservations_business_ids ON public.reservations;
CREATE TRIGGER trg_reservations_business_ids
  BEFORE INSERT ON public.reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_reservation_business_ids();

-- ============================================================================
-- 8. Database View: public.reservation_details (security_invoker = true)
--    Respects caller RLS policies; never exposes customer data to anon/others.
-- ============================================================================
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
  -- Additional operational metadata
  r.entry_type                                                         AS entry_type,
  r.block_reason                                                       AS block_reason,
  r.notes                                                              AS notes,
  r.start_at                                                           AS start_at,
  r.end_at                                                             AS end_at,
  r.cancelled_at                                                       AS cancelled_at,
  r.created_at                                                         AS created_at,
  r.id                                                                 AS reservation_uuid,
  r.salon_id                                                           AS salon_uuid
FROM public.reservations r
INNER JOIN public.salons s   ON s.id = r.salon_id
INNER JOIN public.barbers b  ON b.id = r.barber_id
LEFT JOIN public.services sv ON sv.id = r.service_id
LEFT JOIN public.customers c ON c.id = r.customer_id;

-- Explicit table grants so `security_invoker = true` works on both Supabase and plain PostgreSQL.
-- RLS policies still strictly restrict `reservations` and `customers` to the salon's own owner.
REVOKE ALL ON public.customers FROM PUBLIC, anon;
GRANT SELECT, UPDATE ON public.customers TO authenticated;
GRANT SELECT ON public.salons, public.barbers, public.services, public.reservations TO authenticated;

REVOKE ALL ON public.reservation_details FROM PUBLIC, anon;
GRANT SELECT ON public.reservation_details TO authenticated;

-- ============================================================================
-- 9. Additive RPC updates (preserve existing signatures & security checks)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_salon_public(p_slug text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_salon public.salons%ROWTYPE;
  v_barber public.barbers%ROWTYPE;
  v_hours jsonb;
  v_services jsonb;
BEGIN
  IF p_slug IS NOT NULL AND btrim(p_slug) <> '' THEN
    SELECT * INTO v_salon
    FROM public.salons
    WHERE slug = lower(btrim(p_slug)) AND is_published = true
    LIMIT 1;
  ELSE
    SELECT * INTO v_salon
    FROM public.salons
    WHERE is_published = true
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SALON_NOT_FOUND', 'message', 'Salon not found.');
  END IF;

  SELECT * INTO v_barber
  FROM public.barbers
  WHERE salon_id = v_salon.id AND is_active = true
  ORDER BY sort_order ASC, created_at ASC
  LIMIT 1;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'day_of_week', oh.day_of_week,
        'is_open', oh.is_open,
        'open_time', to_char(oh.open_time, 'HH24:MI'),
        'close_time', to_char(oh.close_time, 'HH24:MI')
      )
      ORDER BY oh.day_of_week
    ),
    '[]'::jsonb
  ) INTO v_hours
  FROM public.opening_hours oh
  WHERE oh.salon_id = v_salon.id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', sv.id,
        'service_code', sv.service_code,
        'name', sv.name,
        'description', sv.description,
        'price_inr', sv.price_inr,
        'duration_minutes', sv.duration_minutes,
        'sort_order', sv.sort_order
      )
      ORDER BY sv.sort_order ASC, sv.created_at ASC
    ),
    '[]'::jsonb
  ) INTO v_services
  FROM public.services sv
  WHERE sv.salon_id = v_salon.id
    AND sv.is_active = true
    AND sv.is_published = true;

  RETURN jsonb_build_object(
    'ok', true,
    'salon', jsonb_build_object(
      'id', v_salon.id,
      'salon_code', v_salon.salon_code,
      'slug', v_salon.slug,
      'name', v_salon.name,
      'tagline', v_salon.tagline,
      'address', v_salon.address,
      'city', v_salon.city,
      'landmark', v_salon.landmark,
      'phone', v_salon.phone,
      'directions_url', v_salon.directions_url,
      'timezone', v_salon.timezone,
      'slot_interval_minutes', v_salon.slot_interval_minutes,
      'booking_lead_minutes', v_salon.booking_lead_minutes,
      'booking_horizon_days', v_salon.booking_horizon_days
    ),
    'barber', CASE WHEN v_barber.id IS NOT NULL THEN jsonb_build_object(
      'id', v_barber.id,
      'barber_code', v_barber.barber_code,
      'name', v_barber.name,
      'bio', v_barber.bio
    ) ELSE NULL END,
    'opening_hours', v_hours,
    'services', v_services
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.owner_get_my_salons()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'owner_code', so.owner_code,
        'salon', jsonb_build_object(
          'id', s.id,
          'salon_code', s.salon_code,
          'slug', s.slug,
          'name', s.name,
          'tagline', s.tagline,
          'address', s.address,
          'city', s.city,
          'landmark', s.landmark,
          'phone', s.phone,
          'directions_url', s.directions_url,
          'timezone', s.timezone,
          'slot_interval_minutes', s.slot_interval_minutes,
          'booking_lead_minutes', s.booking_lead_minutes,
          'booking_horizon_days', s.booking_horizon_days,
          'is_published', s.is_published
        ),
        'barber', (
          SELECT jsonb_build_object(
            'id', b.id,
            'barber_code', b.barber_code,
            'name', b.name,
            'bio', b.bio
          )
          FROM public.barbers b
          WHERE b.salon_id = s.id AND b.is_active = true
          ORDER BY b.sort_order ASC, b.created_at ASC
          LIMIT 1
        ),
        'opening_hours', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'day_of_week', oh.day_of_week,
              'is_open', oh.is_open,
              'open_time', to_char(oh.open_time, 'HH24:MI'),
              'close_time', to_char(oh.close_time, 'HH24:MI')
            )
            ORDER BY oh.day_of_week
          )
          FROM public.opening_hours oh
          WHERE oh.salon_id = s.id
        ), '[]'::jsonb),
        'services', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', sv.id,
              'service_code', sv.service_code,
              'name', sv.name,
              'description', sv.description,
              'price_inr', sv.price_inr,
              'duration_minutes', sv.duration_minutes,
              'is_published', sv.is_published,
              'is_active', sv.is_active,
              'sort_order', sv.sort_order
            )
            ORDER BY sv.sort_order ASC, sv.created_at ASC
          )
          FROM public.services sv
          WHERE sv.salon_id = s.id AND sv.is_active = true
        ), '[]'::jsonb)
      )
      ORDER BY s.created_at ASC
    ),
    '[]'::jsonb
  ) INTO v_result
  FROM public.salons s
  INNER JOIN public.salon_owners so ON so.salon_id = s.id
  WHERE so.user_id = auth.uid();

  RETURN jsonb_build_object('ok', true, 'salons', v_result);
END;
$$;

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

  RETURN jsonb_build_object(
    'ok', true,
    'date', p_date,
    'reservations', v_items
  );
END;
$$;

-- New owner-only cross-date search RPC (strictly scoped to one owned salon)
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

  RETURN jsonb_build_object(
    'ok', true,
    'query', v_q,
    'reservations', v_items
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.owner_upsert_service(
  p_salon_id uuid,
  p_service_id uuid,
  p_name text,
  p_description text,
  p_price_inr integer,
  p_duration_minutes integer,
  p_is_published boolean DEFAULT true,
  p_is_active boolean DEFAULT true,
  p_sort_order integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_name text;
  v_clean_desc text;
  v_service public.services%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_salon_owner(p_salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  v_clean_name := btrim(COALESCE(p_name, ''));
  v_clean_desc := left(btrim(COALESCE(p_description, '')), 240);

  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Service name must be 2 to 80 characters.');
  END IF;

  IF p_price_inr IS NULL OR p_price_inr < 0 OR p_price_inr > 100000 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Price must be between ₹0 and ₹1,00,000.');
  END IF;

  IF p_duration_minutes IS NULL OR p_duration_minutes < 5 OR p_duration_minutes > 480 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Duration must be between 5 and 480 minutes.');
  END IF;

  IF p_service_id IS NULL THEN
    INSERT INTO public.services (
      salon_id, name, description, price_inr, duration_minutes, is_published, is_active, sort_order
    )
    VALUES (
      p_salon_id, v_clean_name, v_clean_desc, p_price_inr, p_duration_minutes,
      COALESCE(p_is_published, true), COALESCE(p_is_active, true), COALESCE(p_sort_order, 0)
    )
    RETURNING * INTO v_service;
  ELSE
    UPDATE public.services
    SET
      name = v_clean_name,
      description = v_clean_desc,
      price_inr = p_price_inr,
      duration_minutes = p_duration_minutes,
      is_published = COALESCE(p_is_published, is_published),
      is_active = COALESCE(p_is_active, is_active),
      sort_order = COALESCE(p_sort_order, sort_order)
    WHERE id = p_service_id AND salon_id = p_salon_id
    RETURNING * INTO v_service;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Service not found.');
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'service', jsonb_build_object(
      'id', v_service.id,
      'service_code', v_service.service_code,
      'name', v_service.name,
      'description', v_service.description,
      'price_inr', v_service.price_inr,
      'duration_minutes', v_service.duration_minutes,
      'is_published', v_service.is_published,
      'is_active', v_service.is_active,
      'sort_order', v_service.sort_order
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.owner_create_booking(
  p_salon_id uuid,
  p_service_id uuid,
  p_start_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_source text,
  p_notes text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_salon public.salons%ROWTYPE;
  v_barber public.barbers%ROWTYPE;
  v_service public.services%ROWTYPE;
  v_existing public.reservations%ROWTYPE;
  v_inserted public.reservations%ROWTYPE;
  v_clean_name text;
  v_clean_phone text;
  v_clean_notes text;
  v_clean_key text;
  v_end_at timestamptz;
  v_ref text;
  v_attempts integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_salon_owner(p_salon_id) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE = '42501';
  END IF;

  IF p_source NOT IN ('walk_in', 'phone') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'message', 'Booking source must be walk-in or phone.');
  END IF;

  SELECT * INTO v_salon FROM public.salons WHERE id = p_salon_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SALON_NOT_FOUND', 'message', 'Salon not found.');
  END IF;

  SELECT * INTO v_barber
  FROM public.barbers
  WHERE salon_id = v_salon.id AND is_active = true
  ORDER BY sort_order ASC, created_at ASC
  LIMIT 1;

  v_clean_key := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  IF v_clean_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.reservations
    WHERE salon_id = v_salon.id AND idempotency_key = v_clean_key AND entry_type = 'booking';

    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok', true,
        'idempotent_replay', true,
        'reservation', jsonb_build_object(
          'id', v_existing.id,
          'booking_code', v_existing.booking_code,
          'entry_type', v_existing.entry_type,
          'source', v_existing.source,
          'status', v_existing.status,
          'booking_ref', v_existing.booking_ref,
          'salon_code', v_salon.salon_code,
          'salon_name', v_salon.name,
          'barber_code', v_barber.barber_code,
          'barber_name', v_barber.name,
          'service_id', v_existing.service_id,
          'service_name', v_existing.service_name_snapshot,
          'price_inr', v_existing.service_price_inr_snapshot,
          'duration_minutes', v_existing.service_duration_minutes_snapshot,
          'customer_code', v_existing.customer_code,
          'customer_name', v_existing.customer_name,
          'customer_phone', v_existing.customer_phone,
          'notes', v_existing.notes,
          'start_at', v_existing.start_at,
          'end_at', v_existing.end_at
        )
      );
    END IF;
  END IF;

  v_clean_name := regexp_replace(btrim(COALESCE(p_customer_name, '')), '\s+', ' ', 'g');
  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'field', 'customer_name', 'message', 'Enter a customer name (2 to 80 characters).');
  END IF;

  v_clean_phone := public.normalize_indian_phone(p_customer_phone);
  IF v_clean_phone IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'field', 'customer_phone', 'message', 'Enter a valid 10-digit Indian mobile number.');
  END IF;

  v_clean_notes := NULLIF(left(btrim(COALESCE(p_notes, '')), 240), '');

  IF v_barber.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'BARBER_UNAVAILABLE', 'message', 'No active barber found.');
  END IF;

  SELECT * INTO v_service
  FROM public.services
  WHERE id = p_service_id AND salon_id = v_salon.id AND is_active = true;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SERVICE_NOT_FOUND', 'message', 'Selected service not found.');
  END IF;

  IF p_start_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALIDATION_ERROR', 'field', 'start_at', 'message', 'Select a start time.');
  END IF;

  v_end_at := p_start_at + make_interval(mins => v_service.duration_minutes);

  LOOP
    v_attempts := v_attempts + 1;
    v_ref := public.generate_booking_ref();

    BEGIN
      INSERT INTO public.reservations (
        salon_id,
        barber_id,
        entry_type,
        source,
        status,
        booking_ref,
        idempotency_key,
        service_id,
        service_name_snapshot,
        service_price_inr_snapshot,
        service_duration_minutes_snapshot,
        customer_name,
        customer_phone,
        notes,
        start_at,
        end_at,
        created_by
      )
      VALUES (
        v_salon.id,
        v_barber.id,
        'booking',
        p_source,
        'confirmed',
        v_ref,
        v_clean_key,
        v_service.id,
        v_service.name,
        v_service.price_inr,
        v_service.duration_minutes,
        v_clean_name,
        v_clean_phone,
        v_clean_notes,
        p_start_at,
        v_end_at,
        auth.uid()
      )
      RETURNING * INTO v_inserted;
      EXIT;
    EXCEPTION
      WHEN exclusion_violation THEN
        RETURN jsonb_build_object(
          'ok', false,
          'code', 'SLOT_UNAVAILABLE',
          'message', 'That time overlaps an existing booking or blocked window.'
        );
      WHEN unique_violation THEN
        IF v_clean_key IS NOT NULL THEN
          SELECT * INTO v_existing
          FROM public.reservations
          WHERE salon_id = v_salon.id AND idempotency_key = v_clean_key AND entry_type = 'booking';
          IF FOUND THEN
            RETURN jsonb_build_object(
              'ok', true,
              'idempotent_replay', true,
              'reservation', jsonb_build_object(
                'id', v_existing.id,
                'booking_code', v_existing.booking_code,
                'entry_type', v_existing.entry_type,
                'source', v_existing.source,
                'status', v_existing.status,
                'booking_ref', v_existing.booking_ref,
                'salon_code', v_salon.salon_code,
                'salon_name', v_salon.name,
                'barber_code', v_barber.barber_code,
                'barber_name', v_barber.name,
                'service_id', v_existing.service_id,
                'service_code', v_service.service_code,
                'service_name', v_existing.service_name_snapshot,
                'price_inr', v_existing.service_price_inr_snapshot,
                'duration_minutes', v_existing.service_duration_minutes_snapshot,
                'customer_code', v_existing.customer_code,
                'customer_name', v_existing.customer_name,
                'customer_phone', v_existing.customer_phone,
                'notes', v_existing.notes,
                'start_at', v_existing.start_at,
                'end_at', v_existing.end_at
              )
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
    'reservation', jsonb_build_object(
      'id', v_inserted.id,
      'booking_code', v_inserted.booking_code,
      'entry_type', v_inserted.entry_type,
      'source', v_inserted.source,
      'status', v_inserted.status,
      'booking_ref', v_inserted.booking_ref,
      'salon_code', v_salon.salon_code,
      'salon_name', v_salon.name,
      'barber_code', v_barber.barber_code,
      'barber_name', v_barber.name,
      'service_id', v_inserted.service_id,
      'service_code', v_service.service_code,
      'service_name', v_inserted.service_name_snapshot,
      'price_inr', v_inserted.service_price_inr_snapshot,
      'duration_minutes', v_inserted.service_duration_minutes_snapshot,
      'customer_code', v_inserted.customer_code,
      'customer_name', v_inserted.customer_name,
      'customer_phone', v_inserted.customer_phone,
      'notes', v_inserted.notes,
      'start_at', v_inserted.start_at,
      'end_at', v_inserted.end_at
    )
  );
END;
$$;

-- ============================================================================
-- 10. Strict grants on new/updated helpers and RPCs
-- ============================================================================
-- format_business_code is a pure immutable string formatter (no table access).
REVOKE ALL ON FUNCTION public.format_business_code(text, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.format_business_code(text, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.assign_owner_business_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assign_reservation_business_ids() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_salon_public(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_salon_public(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.owner_get_my_salons() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_get_my_salons() TO authenticated;

REVOKE ALL ON FUNCTION public.owner_get_dashboard(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_get_dashboard(uuid, date) TO authenticated;

REVOKE ALL ON FUNCTION public.owner_search_reservations(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_search_reservations(uuid, text, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.owner_upsert_service(uuid, uuid, text, text, integer, integer, boolean, boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_upsert_service(uuid, uuid, text, text, integer, integer, boolean, boolean, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.owner_create_booking(uuid, uuid, timestamptz, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_create_booking(uuid, uuid, timestamptz, text, text, text, text, text) TO authenticated;
