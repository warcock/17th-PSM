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
create policy "delete par approvals" on public.par_approvals
  for delete to authenticated
  using (public.has_permission('par.review') or public.has_permission('par.manage'));

-- Attachments: anyone who can submit a PAR can manage its attachments
-- (same trust level as the previous supervisor-scoped policy).
drop policy if exists "manage par attachments" on public.par_attachments;
create policy "manage par attachments" on public.par_attachments
  for all to authenticated
  using (public.has_permission('par.submit'))
  with check (public.has_permission('par.submit'));
