-- Trimly pilot seed data
-- Editable demo salon, single bookable barber, opening hours, and 3 sample services.
-- Safe to re-run (idempotent via fixed UUIDs and ON CONFLICT).

DO $$
DECLARE
  v_salon_id  constant uuid := '11111111-1111-4111-8111-111111111101';
  v_barber_id constant uuid := '22222222-2222-4222-8222-222222222201';
  v_srv_1     constant uuid := '33333333-3333-4333-8333-333333333301';
  v_srv_2     constant uuid := '33333333-3333-4333-8333-333333333302';
  v_srv_3     constant uuid := '33333333-3333-4333-8333-333333333303';
BEGIN
  INSERT INTO public.salons (
    id, slug, name, tagline, address, city, landmark, phone, directions_url,
    timezone, slot_interval_minutes, booking_lead_minutes, booking_horizon_days, is_published
  )
  VALUES (
    v_salon_id,
    'trimly-studio',
    'Trimly Studio',
    'Precision cuts & sharp grooming, by appointment.',
    '12th Main Road, HAL 2nd Stage, Indiranagar',
    'Bengaluru',
    'Opposite Third Wave Coffee',
    '+91 98450 12345',
    'https://maps.google.com/?q=12th+Main+Road+Indiranagar+Bengaluru',
    'Asia/Kolkata',
    15,
    15,
    14,
    true
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.barbers (id, salon_id, name, bio, is_active, sort_order)
  VALUES (
    v_barber_id,
    v_salon_id,
    'Arjun Mehta',
    'Master barber — 9 years specializing in skin fades, textured crops, and straight-razor beard work.',
    true,
    1
  )
  ON CONFLICT (id) DO NOTHING;

  -- Opening hours (0 = Sunday .. 6 = Saturday). Closed on Monday for demo variety.
  INSERT INTO public.opening_hours (salon_id, day_of_week, is_open, open_time, close_time)
  VALUES
    (v_salon_id, 0, true,  '10:00', '20:00'), -- Sunday
    (v_salon_id, 1, false, '10:00', '21:00'), -- Monday (closed)
    (v_salon_id, 2, true,  '10:00', '21:00'), -- Tuesday
    (v_salon_id, 3, true,  '10:00', '21:00'), -- Wednesday
    (v_salon_id, 4, true,  '10:00', '21:00'), -- Thursday
    (v_salon_id, 5, true,  '10:00', '21:30'), -- Friday
    (v_salon_id, 6, true,  '09:30', '21:30')  -- Saturday
  ON CONFLICT (salon_id, day_of_week) DO NOTHING;

  -- Three sample services
  INSERT INTO public.services (id, salon_id, name, description, price_inr, duration_minutes, is_published, is_active, sort_order)
  VALUES
    (
      v_srv_1,
      v_salon_id,
      'Signature Haircut',
      'Consultation, precision scissor or fade cut, scalp rinse, and matte finish styling.',
      600,
      30,
      true,
      true,
      1
    ),
    (
      v_srv_2,
      v_salon_id,
      'Beard Sculpt & Hot Towel',
      'Sharp cheek and neckline detailing, steam towel treatment, and cedarwood beard oil.',
      400,
      20,
      true,
      true,
      2
    ),
    (
      v_srv_3,
      v_salon_id,
      'The Full Groom',
      'Signature haircut paired with beard sculpt, hot towel ritual, and charcoal express cleanse.',
      950,
      50,
      true,
      true,
      3
    )
  ON CONFLICT (id) DO NOTHING;
END $$;
