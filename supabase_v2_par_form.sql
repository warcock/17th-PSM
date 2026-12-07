-- ─── PAR form v2 ─────────────────────────────────────────────────────────────
-- 1. Widen the PAR type check to include suspension + reinstatement.
-- 2. Supporting-evidence kind on par_attachments.
-- 3. par_approver_candidates() · lists user accounts authorized to review PARs,
--    since user_profiles is only readable by the owner (RLS).
-- Idempotent · safe to re-run.

-- 1 · type constraint ────────────────────────────────────────────────────────
alter table public.personnel_action_requests
  drop constraint if exists personnel_action_requests_type_check;
alter table public.personnel_action_requests
  add constraint personnel_action_requests_type_check
  check (type in ('loa','transfer','resignation','promotion','demotion',
                  'suspension','termination','reinstatement','other'));

-- 2 · evidence kind ──────────────────────────────────────────────────────────
alter table public.par_attachments
  add column if not exists kind text not null default 'document';

-- 3 · approver directory ─────────────────────────────────────────────────────
-- Returns personnel linked to user accounts whose profile role can review PARs.
-- The client filters further by action tier (elevated types need command+).
create or replace function public.par_approver_candidates()
returns table (personnel_id text, display_name text, role text)
language sql stable security definer set search_path = public as $$
  select up.personnel_id, up.display_name, up.role
  from public.user_profiles up
  where up.role in ('supervisor','high_command','command','admin')
    and up.personnel_id is not null
  order by up.display_name;
$$;

grant execute on function public.par_approver_candidates() to authenticated;
