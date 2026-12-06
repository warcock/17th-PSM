-- supabase_v2_hours.sql
-- Trooper duty hours logged by supervisors+; powers the Dashboard "Top troopers"
-- leaderboard. Shared across all users (unlike the old localStorage version).
-- Apply after supabase_v2_foundation.sql.

create table if not exists public.trooper_hours (
  id text primary key default gen_random_uuid()::text,
  personnel_id text not null references public.personnel(id) on delete cascade,
  week_start date not null,               -- Monday of the ISO week the hours count toward
  hours integer not null default 0 check (hours >= 0),
  minutes integer not null default 0 check (minutes >= 0 and minutes <= 59),
  note text not null default '',
  logged_by text not null default '',     -- display name of the supervisor who logged it
  created_at timestamptz not null default now()
);

create index if not exists trooper_hours_personnel_idx on public.trooper_hours (personnel_id);
create index if not exists trooper_hours_week_idx on public.trooper_hours (week_start);

alter table public.trooper_hours enable row level security;

-- Anyone who can view personnel can see the leaderboard.
drop policy if exists "read trooper hours" on public.trooper_hours;
create policy "read trooper hours" on public.trooper_hours
  for select to authenticated
  using (public.has_permission('personnel.view'));

-- Supervisors+ log hours (personnel.edit is the supervisor-tier grant).
drop policy if exists "log trooper hours" on public.trooper_hours;
create policy "log trooper hours" on public.trooper_hours
  for insert to authenticated
  with check (public.has_permission('personnel.edit'));

-- Entries are an immutable log — no update/delete policies.
