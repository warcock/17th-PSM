-- ═══════════════════════════════════════════════════════════════════════════
-- SASP Personnel Management System — Schema v2: resigned archive & polish
-- Separation events, Resigned/Terminated statuses, archive RLS.
-- Apply AFTER supabase_v2_fto.sql.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Allow separated statuses on personnel ───────────────────────────────────

alter table public.personnel drop constraint if exists personnel_status_check;
alter table public.personnel
  add constraint personnel_status_check
  check (status in ('Active','LOA','Suspended','Inactive','Cadet','Graduated',
                    'Resigned','Terminated','Unknown'));

-- ─── Separation events ───────────────────────────────────────────────────────
-- One row per separation; reinstatement sets reinstated_on rather than
-- deleting the record, so the full separation history is preserved.

create table if not exists public.separation_events (
  id uuid primary key default gen_random_uuid(),
  personnel_id text not null references public.personnel(id) on delete cascade,
  type text not null check (type in ('resignation','termination')),
  separated_on date not null default current_date,
  reason text not null default '',
  par_id text references public.personnel_action_requests(id) on delete set null,
  authority text not null default '',
  reinstated_on date,
  reinstated_by text not null default '',
  notes text not null default '',
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists sep_personnel_idx on public.separation_events(personnel_id, separated_on desc);

alter table public.separation_events enable row level security;

drop policy if exists "read separations" on public.separation_events;
create policy "read separations" on public.separation_events
  for select to authenticated using (public.has_permission('resigned.view'));
drop policy if exists "manage separations" on public.separation_events;
create policy "manage separations" on public.separation_events
  for all to authenticated
  using (public.has_permission('resigned.manage'))
  with check (public.has_permission('resigned.manage'));

-- ─── Personnel read policy: separated records require archive access ────────
-- Active personnel remain readable by all signed-in users; Resigned/Terminated
-- rows are only visible to resigned.view holders (plus self via personnel link
-- is intentionally NOT granted — separated members lose routine file access).

drop policy if exists "read personnel" on public.personnel;
create policy "read personnel" on public.personnel for select to authenticated
  using (status not in ('Resigned','Terminated') or public.has_permission('resigned.view'));

-- ─── Career event types for separation lifecycle ─────────────────────────────
-- 'resigned', 'terminated', 'reinstatement' are already permitted values in the
-- career_events check constraint from supabase_v2_dossier.sql.
