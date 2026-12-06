# SASP Personnel Management System — Development Status

## Architecture (rebuilt)

- **Theme**: light "modern institutional archive" — warm paper neutrals, Fraunces serif display + Inter, muted navy accents. No dark sidebar.
- **Data layer** (`src/lib/`):
  - `types/index.ts` — full domain model (personnel, subdivisions w/ separate membership+leadership, career events, discipline, documents, cadets, PARs, vacancies, audit, settings) + role/permission matrix.
  - `seed.ts` — transforms `data/initial_import.json` (roster CSVs) into the domain model. Preserves source values verbatim; never invents memberships, leadership, or history.
  - `store.tsx` — `DatabaseProvider` + `useDatabase()`/`mutate()`. StrictMode-safe synchronous mutations with automatic audit entries. Persists to `localStorage` in demo mode, or delegates diff-writes to `supabaseStore`.
  - `supabaseStore.ts` — loads/persists the same `Database` shape against the normalized schema in `supabase_schema.sql`.
  - `actions.ts` — domain operations: personnel CRUD, subdivision membership/leadership, career events, discipline, documents, cadet training/graduation, full PAR lifecycle (`createPar` → `parTransition` → `completePar` applies personnel changes + career events).
- **Pages**: Dashboard (editorial ledger + Recharts), PersonnelArchive (GSAP folder wall + register), Dossier (immersive file view, GSAP open/close, index tabs), Pars/ParNew/ParDetail (document register + workflow), Cadets, Subdivisions, Discipline, Career, Audit, Settings, Login.

## Modes

- **Demo mode** (no/placeholder Supabase env): full app, admin role, localStorage persistence (`sasp-pms-v2` key), clearly labeled in UI.
- **Supabase mode**: set `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`, run `supabase_schema.sql`, create `user_profiles` rows with roles.

## Verified

- `npm run build` (tsc + vite) clean.
- Seed transform + PAR lifecycle smoke-tested: LOA completion flips status + writes career events; promotion updates rank; subdivision membership/leadership independent.

## Known boundaries

- Document "attachments" store metadata (name/size/kind); binary upload to Supabase Storage is schema-ready but not wired in demo mode.
- Supabase `persist()` does diff-based writes per table; child collections (PAR approvals/attachments, subdivision members/leadership) are replaced per changed parent.
