-- supabase_v2_par_access.sql
-- Open PAR submission to every rank and restrict cadet-subject PARs to
-- transfer / resignation / other (cadet phase extensions use "Other").
-- Apply after supabase_v2_foundation.sql (and the other v2 migrations).

-- ─── 1. Permission matrix: every role may submit PARs ────────────────────────
-- supervisor/command/high_command already hold par.submit via their own rules;
-- this adds the missing viewer grant. Admins are implicit.
insert into public.permission_rules (permission_key, scope_type, scope_value, allowed, note)
values ('par.submit', 'role', 'viewer', true, 'All ranks may submit PARs (LOA, transfer, etc.)')
on conflict (permission_key, scope_type, scope_value)
do update set allowed = true, note = excluded.note;

-- Supervisors review submitted PARs (request info / move through review);
-- approval authority stays with High Command and above.
insert into public.permission_rules (permission_key, scope_type, scope_value, allowed, note)
values ('par.review', 'role', 'supervisor', true, 'Supervisors review submitted PARs')
on conflict (permission_key, scope_type, scope_value)
do update set allowed = true, note = excluded.note;

-- ─── 2. PAR RLS — replace legacy has_role() policies with permission checks ──

drop policy if exists "read own pars" on public.personnel_action_requests;
drop policy if exists "supervisors manage pars" on public.personnel_action_requests;
drop policy if exists "read pars" on public.personnel_action_requests;
drop policy if exists "submit pars" on public.personnel_action_requests;
drop policy if exists "update own pars" on public.personnel_action_requests;
drop policy if exists "review pars" on public.personnel_action_requests;

-- Reviewers/managers see everything; submitters see their own requests.
create policy "read pars" on public.personnel_action_requests
  for select to authenticated
  using (
    public.has_permission('par.review')
    or public.has_permission('par.manage')
    or requester_name = (
      select display_name from public.user_profiles where user_id = auth.uid()
    )
  );

-- Anyone with par.submit may create a PAR. When the subject is a cadet, only
-- transfer / resignation / other are allowed (phase extensions = "Other").
create policy "submit pars" on public.personnel_action_requests
  for insert to authenticated
  with check (
    public.has_permission('par.submit')
    and (
      type in ('transfer', 'resignation', 'other')
      or not exists (
        select 1 from public.personnel pe
        where pe.id = subject_id and pe.kind = 'cadet'
      )
    )
  );

-- Requesters may update their own PARs (draft edits); reviewers/managers may
-- update any PAR (status transitions, decisions).
create policy "update own pars" on public.personnel_action_requests
  for update to authenticated
  using (
    requester_name = (
      select display_name from public.user_profiles where user_id = auth.uid()
    )
  )
  with check (
    requester_name = (
      select display_name from public.user_profiles where user_id = auth.uid()
    )
  );

create policy "review pars" on public.personnel_action_requests
  for update to authenticated
  using (public.has_permission('par.review') or public.has_permission('par.manage'))
  with check (public.has_permission('par.review') or public.has_permission('par.manage'));

-- ─── 3. PAR child tables ─────────────────────────────────────────────────────
-- Approvals: submitters may only append the 'submitted' marker; reviewers may
-- do everything (decision entries, level changes).
drop policy if exists "manage par approvals" on public.par_approvals;
drop policy if exists "insert par approvals" on public.par_approvals;
drop policy if exists "update par approvals" on public.par_approvals;
drop policy if exists "delete par approvals" on public.par_approvals;
drop policy if exists "update own submitted approvals" on public.par_approvals;
create policy "insert par approvals" on public.par_approvals
  for insert to authenticated
  with check (
    public.has_permission('par.review')
    or (public.has_permission('par.submit') and action = 'submitted')
  );
create policy "update par approvals" on public.par_approvals
  for update to authenticated
  using (public.has_permission('par.review') or public.has_permission('par.manage'))
  with check (public.has_permission('par.review') or public.has_permission('par.manage'));

-- Requesters may update their own 'submitted' marker rows (the sync layer
-- upserts approvals, which fires the update policy on conflict).
create policy "update own submitted approvals" on public.par_approvals
  for update to authenticated
  using (
    action = 'submitted'
    and exists (
      select 1 from public.personnel_action_requests par
      where par.id = par_approvals.par_id
        and par.requester_name = (
          select display_name from public.user_profiles where user_id = auth.uid()
        )
    )
  )
  with check (
    action = 'submitted'
    and exists (
      select 1 from public.personnel_action_requests par
      where par.id = par_approvals.par_id
        and par.requester_name = (
          select display_name from public.user_profiles where user_id = auth.uid()
        )
    )
  );
create policy "delete par approvals" on public.par_approvals
  for delete to authenticated
  using (public.has_permission('par.review') or public.has_permission('par.manage'));

-- ─── 4. Server-side PAR ref generator ────────────────────────────────────────
-- Client-side numbering can't see other users' PARs (RLS), so refs are issued
-- here where the full table is visible. Security definer · granted to all
-- authenticated users since any rank may submit.
create or replace function public.next_par_ref()
returns text language plpgsql security definer set search_path = public as $$
declare
  y int := extract(year from now())::int;
  mx int;
begin
  select coalesce(max(
    nullif(regexp_replace(ref, '^PAR-' || y || '-0*', ''), '')::int
  ), 0) into mx
  from public.personnel_action_requests
  where ref ~ ('^PAR-' || y || '-[0-9]+$');
  return 'PAR-' || y || '-' || lpad((mx + 1)::text, 4, '0');
end $$;

revoke all on function public.next_par_ref() from public;
grant execute on function public.next_par_ref() to authenticated;

-- ─── 5. Shared app-settings row ──────────────────────────────────────────────
-- Every mutation persists seq counters + UI settings to system_settings('app').
-- Without this, non-admin saves fail at the final write even when everything
-- else succeeded. Scoped to the 'app' row only; admins keep full control.
drop policy if exists "users write app settings" on public.system_settings;
create policy "users write app settings" on public.system_settings
  for insert to authenticated
  with check (key = 'app');
create policy "users update app settings" on public.system_settings
  for update to authenticated
  using (key = 'app')
  with check (key = 'app');

-- ─── 6. Audit log appends ────────────────────────────────────────────────────
-- Every mutation writes an audit entry; without an insert policy the whole
-- save fails for non-privileged roles. Recreate the permissive append policy.
drop policy if exists "append audit" on public.audit_logs;
create policy "append audit" on public.audit_logs
  for insert to authenticated
  with check (true);

-- Attachments: anyone who can submit a PAR can manage its attachments
-- (same trust level as the previous supervisor-scoped policy).
drop policy if exists "manage par attachments" on public.par_attachments;
create policy "manage par attachments" on public.par_attachments
  for all to authenticated
  using (public.has_permission('par.submit'))
  with check (public.has_permission('par.submit'));
