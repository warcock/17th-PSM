# SASP Personnel Management System

Personnel administration platform for the **San Andreas State Police (SASP)** — 17th Street RP.

Designed as a **modern institutional archive**: a light, editorial interface built around interactive personnel dossiers — physical-inspired file folders that open into document-style records — plus a complete Personnel Action Request (PAR) workflow.

## Stack

- **React 18 + TypeScript + Vite**
- **Tailwind CSS** — warm-paper institutional palette, Fraunces display serif + Inter
- **Supabase** (PostgreSQL + Auth + RLS) — optional; app runs fully in demo mode without it
- **GSAP** — dossier open/close choreography, archive stagger
- **Motion** — modal/drawer/page transitions
- **Lenis** — smooth scrolling (respects `prefers-reduced-motion`)
- **Recharts** — dashboard visualizations
- **Lucide React** — iconography

## Quick start (demo mode)

```bash
npm install
npm run dev
```

Open http://localhost:5173, click **Enter demo workspace** on the sign-in screen. The app loads the seeded SASP roster (21 officers, 8 cadets, 63+ vacant billets) and persists all changes to `localStorage`. Everything is fully functional — create records, submit and approve PARs, manage subdivisions — but data stays in this browser and is clearly labeled **DEMO MODE**.

## Production setup (Supabase)

1. Create a Supabase project.
2. In the SQL editor, run **`supabase_schema.sql`** (tables, indexes, RLS policies, integrity triggers).
3. Create `.env` (or set Vercel/Netlify env vars):

   ```
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

4. Create users via Supabase Auth, then set roles in `user_profiles`:

   ```sql
   insert into public.user_profiles (user_id, display_name, role)
   values ('<auth-user-uuid>', 'Display Name', 'admin'); -- viewer|supervisor|command|admin
   ```

5. `npm run dev` / `npm run build` — the app automatically switches to the Supabase data source.

## Features

- **Personnel archive** — folder-wall dossier browser (GSAP-choreographed) + searchable register view
- **Dossiers** — personal record, assignment & units, career timeline, disciplinary record, documents, PARs, cadet training file
- **PAR system** — LOA, transfer, resignation, promotion, demotion, termination (+ configurable "other") with draft → submitted → review → approved/rejected → completed lifecycle, approval history, attachments, and controlled completion that updates personnel records and career timelines
- **Cadets** — training records, FTO assignment, graduation that converts the record to sworn officer while preserving history
- **Subdivisions** — membership and leadership tracked as independent records
- **Disciplinary register** — warnings, strikes, suspensions, IA cases with severity/status/appeals
- **Dashboard** — editorial command overview: ledger stats, rank distribution, subdivision strength, pending PARs, recent activity
- **Audit log** — append-only record of administrative changes
- **Roles** — viewer / supervisor / command / admin with granular permissions enforced by Supabase RLS

## Data import

The seed dataset is built from the supplied roster CSVs via `data/initial_import.json` → `src/lib/seed.ts`. It preserves names, callsigns, ranks, join dates, subdivisions, and disciplinary/timeline entries verbatim; vacant roster slots are kept strictly separate from personnel. No records are fabricated — missing fields stay blank.

## Project structure

```
src/
├── components/   Layout, UI primitives (Modal, Drawer, chips, fields)
├── contexts/     AuthContext (Supabase Auth + demo mode)
├── lib/          store (data layer), seed (import transform + lookups),
│                 actions (domain mutations), supabaseStore (remote adapter)
├── pages/        Dashboard, PersonnelArchive, Dossier, Pars, ParNew,
│                 ParDetail, Cadets, Subdivisions, Discipline, Career,
│                 Audit, Settings, Login
└── types/        Domain model
data/initial_import.json   Seed dataset from roster CSVs
supabase_schema.sql        Full schema + RLS
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Typecheck + production build |
| `npm run preview` | Preview production build |
