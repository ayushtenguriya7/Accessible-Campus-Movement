# Accessible Campus Movement — University Navigation System (UNS)

A Next.js and PostgreSQL web portal for accessible campus navigation, barrier reporting, and estate resolution.

## Modules

1. **Accessible Route Service** — Displays campus buildings on an interactive Leaflet (OpenStreetMap) map, calculates walking routes, and shows per-building ramp, lift, and stair availability.
2. **Barrier Reporting Service** — Allows students and staff to report blocked paths (construction, waterlogging, broken ramps, locked gates, etc.) or broken lifts directly from the map and view detour routes around active barriers.
3. **Estate Resolution Service** — Provides an **Estate Console** for `estate_staff` with KPI summary cards, server-side search/filters/pagination via Next.js Server Actions, optimistic status updates (`pending` → `in_progress` → `resolved`), and **View on Map** navigation.

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack, `src/proxy.js` auth/role gatekeeper, Server Actions)
- **Frontend:** React 19, Tailwind CSS v4, Leaflet (`next/dynamic` with `ssr: false`)
- **Validation:** Zod
- **Authentication & Security:** `bcryptjs` password hashing, `jose` HS256 JWTs in `httpOnly` cookies
- **Database:** PostgreSQL (Neon) via `pg` connection pool (`src/lib/db.js`)

## Getting Started

1. **Configure environment variables** in `.env.local` (see `.env.example`):
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@HOST-pooler.REGION.aws.neon.tech/DBNAME?sslmode=require
   JWT_SECRET=replace_with_a_long_random_secret_string
   ```

2. **Seed the database** (run in order):
   ```bash
   psql "$DATABASE_URL" -f db/users.sql
   psql "$DATABASE_URL" -f db/buildings.sql
   psql "$DATABASE_URL" -f db/barrier_reports.sql
   psql "$DATABASE_URL" -f db/barrier_report_places.sql
   psql "$DATABASE_URL" -f db/lift_reports.sql
   ```

3. **Install dependencies and run the development server:**
   ```bash
   npm install
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Create production build
- `npm run start` — Start production server
- `npm run lint` — Run ESLint

## Test Accounts (For Development Only)

Seed accounts from `db/users.sql`:

| Role | Registration No | Password | Purpose |
| :--- | :--- | :--- | :--- |
| Student | `11111111` | `student123` | Student route planning & barrier reporting |
| Estate Staff | `22222222` | `staff123` | Estate Console & ticket resolution |

Additional development accounts seeded in the shared Neon database (password: `12345678`):
- **Students:** `12340001`, `12340002`, `12340003`
- **Estate Staff:** `22340001`, `22340002`
