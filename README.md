# Trimly

Mobile-first appointment booking web app for a single-barber men’s salon, with a matte black & platinum silver UI (`Inter Tight`), INR pricing, and `Asia/Kolkata` scheduling.

Built with **React**, **TypeScript**, **Tailwind CSS v4**, and **Supabase** (PostgreSQL + Auth + RLS + RPCs).

---

## Features

- **Customer Booking (`/`, `/book/:slug`)**
  - Direct shareable link for WhatsApp or counter QR code
  - Guest booking (no account required): Service → Date & Time → Details → Review → Confirmation
  - Booking reference (`TRM-XXXXXX`), salon address, and optional Directions link
  - Slot conflict recovery: preserves customer details and shows the latest open times
  - Idempotent submission: retries return the same confirmed booking instead of duplicating
- **Salon Owner Portal (`/owner`, `/owner/login`)**
  - Authenticated via Supabase Auth and enforced server-side via `salon_owners` + `SECURITY DEFINER` RPC checks
  - Defaults to today’s schedule in `Asia/Kolkata`, with date switcher
  - Add walk-in or phone bookings, block/remove time ranges, mark bookings completed or cancelled
  - Manage services (existing bookings keep their snapshotted price & duration), opening hours, salon details, and Directions URL
  - Shareable booking link and downloadable high-contrast QR code (**PNG** & **SVG**)

---

## Database Highlights

Migration: [`supabase/migrations/20261228000100_init_trimly.sql`](supabase/migrations/20261228000100_init_trimly.sql)

- **Unified `reservations` table** stores online bookings, owner walk-in/phone bookings, and owner blocked time windows.
- **Database-level overlap protection** using `btree_gist` and an `EXCLUDE USING gist (barber_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)` partial constraint over active statuses (`confirmed`, `completed`, `active`). Half-open `[)` allows back-to-back bookings; cancelling a booking or removing a block releases the time immediately.
- **Immutable snapshots** of `service_name_snapshot`, `service_price_inr_snapshot`, and `service_duration_minutes_snapshot` on every booking.
- **Strict privacy via RLS**: public users can only read published salon details, opening hours, and services, and request generated availability via `get_available_slots`. No public policies exist on `reservations`.

---

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file from the example:

   ```bash
   cp .env.example .env
   ```

   Fill in:

   - `VITE_SUPABASE_URL` — your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` — your Supabase public **anon** key (never use the `service_role` key in client env vars)
   - `VITE_PUBLIC_BOOKING_URL` — canonical public URL used for the WhatsApp link and downloadable counter QR code (e.g. `https://book.yoursalon.in` in production or `http://localhost:5173` locally)
   - `VITE_DEFAULT_SALON_SLUG` — optional default slug (seeded as `trimly-studio`)

3. Run the development server:

   ```bash
   npm run dev
   ```

---

## Database Setup & Seed Data

Run both SQL files against your Supabase PostgreSQL database (via the **Supabase Dashboard → SQL Editor** or Supabase CLI):

1. [`supabase/migrations/20261228000100_init_trimly.sql`](supabase/migrations/20261228000100_init_trimly.sql)
2. [`supabase/seed.sql`](supabase/seed.sql) (adds editable demo salon **Trimly Studio**, barber **Arjun Mehta**, opening hours, and 3 sample services)

If using the Supabase CLI:

```bash
supabase db push
psql "$DATABASE_URL" -f supabase/seed.sql
```

---

## Creating the First Salon Owner

1. In **Supabase Dashboard → Authentication → Users**, click **Add user** and create the owner’s email + password (auto-confirm the email).
2. In **SQL Editor**, link that user to the seeded salon:

   ```sql
   INSERT INTO public.salon_owners (user_id, salon_id, role)
   SELECT u.id, s.id, 'owner'
   FROM auth.users u
   CROSS JOIN public.salons s
   WHERE u.email = 'owner@trimlystudio.in'
     AND s.slug = 'trimly-studio'
   ON CONFLICT (user_id, salon_id) DO NOTHING;
   ```

3. Sign in at `/owner/login` with that email and password.

---

## Public URL & QR Code Setting

The **Share & QR** tab generates the shareable booking link and downloadable PNG/SVG QR code from `VITE_PUBLIC_BOOKING_URL`.

- Locally, set `VITE_PUBLIC_BOOKING_URL=http://localhost:5173`.
- Before printing counter QR codes, set `VITE_PUBLIC_BOOKING_URL` to your deployed HTTPS origin (for example `https://book.trimlystudio.in`) and rebuild/redeploy.

---

## Scripts

```bash
npm run lint       # ESLint check
npm run typecheck  # TypeScript check
npm run test       # Vitest unit tests
npm run build      # Production build (tsc + vite build)
```
