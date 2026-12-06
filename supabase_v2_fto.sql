-- ═══════════════════════════════════════════════════════════════════════════
-- SASP Personnel Management System — Schema v2: FTO management
-- FTO reports, checklist templates, per-cadet checklists.
-- Apply AFTER supabase_v2_recruitment.sql.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── FTO subdivision membership ──────────────────────────────────────────────
-- FTO access is subdivision-based, NOT rank-based. The FTO subdivision is
-- identified by name (configurable subdivisions may rename it — match on the
-- conventional names below).

create or replace function public.is_fto_member()
returns boolean language sql stable security definer set search_path = public as
$$ select exists (
     select 1
     from public.subdivision_memberships m
     join public.subdivisions s on s.id = m.subdivision_id
     where m.personnel_id = public.current_personnel_id()
       and m.ended_on is null
       and (lower(s.name) in ('fto','field training','field training officer')
            or lower(s.name) like '%fto%' or lower(s.name) like '%field training%')
   ) $$;

-- Is the signed-in user the assigned FTO for a cadet?
create or replace function public.is_assigned_fto(cadet_pid text)
returns boolean language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from public.cadet_records c
     where c.personnel_id = cadet_pid
       and c.fto_id = public.current_personnel_id()
   ) $$;

-- Extend my_permissions(): FTO subdivision members automatically receive the
-- FTO/trainee VIEW permissions. Manage permissions still require explicit
-- grants through the permission matrix (e.g. granted to the FTO subdivision).
create or replace function public.my_permissions()
returns setof text language plpgsql stable security definer set search_path = public as
$$
declare
  v_uid uuid := auth.uid();
  v_role text := public.current_role();
  v_subs text[];
  v_key text;
  v_allowed boolean;
begin
  if v_uid is null then return; end if;
  if v_role = 'admin' then
    return query select key from public.permissions;
    return;
  end if;
  select coalesce(array_agg(distinct subdivision_id), '{}') into v_subs
    from public.subdivision_memberships
    where personnel_id = public.current_personnel_id() and ended_on is null;

  for v_key in select key from public.permissions loop
    select r.allowed into v_allowed
    from public.permission_rules r
    where r.permission_key = v_key
      and (
        (r.scope_type = 'user'        and r.scope_value = v_uid::text)
        or (r.scope_type = 'subdivision' and r.scope_value = any (v_subs))
        or (r.scope_type = 'role'       and r.scope_value = v_role)
        or (r.scope_type = 'everyone'   and r.scope_value = '')
      )
    order by case r.scope_type
               when 'user' then 4 when 'subdivision' then 3
               when 'role' then 2 else 1 end desc
    limit 1;
    if coalesce(v_allowed, false) then
      return next v_key;
    end if;
  end loop;

  -- FTO baseline: subdivision membership grants read access to training data.
  if public.is_fto_member() then
    return next 'fto.reports.view';
    return next 'fto.checklists.view';
    return next 'trainees.view';
  end if;
end $$;

-- ─── FTO reports ─────────────────────────────────────────────────────────────

create table if not exists public.fto_reports (
  id uuid primary key default gen_random_uuid(),
  cadet_id text not null references public.personnel(id) on delete cascade,
  fto_id text references public.personnel(id) on delete set null,
  report_date date not null default current_date,
  session_label text not null default '',          -- e.g. "Session 4 — Traffic stop"
  areas_evaluated text[] not null default '{}',
  observations text not null default '',
  strengths text not null default '',
  improvements text not null default '',
  recommendations text not null default '',
  notes text not null default '',
  document_name text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fto_reports_cadet_idx on public.fto_reports(cadet_id, report_date desc);

-- ─── Checklist templates & per-cadet checklists ─────────────────────────────

create table if not exists public.fto_checklist_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.fto_checklist_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.fto_checklist_templates(id) on delete cascade,
  label text not null,
  sort int not null default 0
);
create index if not exists fto_tpl_items_tpl_idx on public.fto_checklist_template_items(template_id);

create table if not exists public.fto_cadet_checklists (
  id uuid primary key default gen_random_uuid(),
  cadet_id text not null unique references public.personnel(id) on delete cascade,
  template_id uuid references public.fto_checklist_templates(id) on delete set null,
  assigned_fto_id text references public.personnel(id) on delete set null,
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fto_checklists_cadet_idx on public.fto_cadet_checklists(cadet_id);

create table if not exists public.fto_checklist_items (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.fto_cadet_checklists(id) on delete cascade,
  label text not null,
  sort int not null default 0,
  completed boolean not null default false,
  completed_on date,
  completed_by text not null default '',
  comments text not null default '',
  eval_notes text not null default ''
);
create index if not exists fto_items_cl_idx on public.fto_checklist_items(checklist_id);

-- ─── Row Level Security ──────────────────────────────────────────────────────

alter table public.fto_reports enable row level security;
alter table public.fto_checklist_templates enable row level security;
alter table public.fto_checklist_template_items enable row level security;
alter table public.fto_cadet_checklists enable row level security;
alter table public.fto_checklist_items enable row level security;

drop policy if exists "read fto reports" on public.fto_reports;
create policy "read fto reports" on public.fto_reports
  for select to authenticated using (public.has_permission('fto.reports.view'));
drop policy if exists "manage fto reports" on public.fto_reports;
create policy "manage fto_reports" on public.fto_reports
  for all to authenticated
  using (public.has_permission('fto.reports.manage'))
  with check (public.has_permission('fto.reports.manage'));

drop policy if exists "read fto templates" on public.fto_checklist_templates;
create policy "read fto templates" on public.fto_checklist_templates
  for select to authenticated using (public.has_permission('fto.checklists.view'));
drop policy if exists "manage fto templates" on public.fto_checklist_templates;
create policy "manage fto templates" on public.fto_checklist_templates
  for all to authenticated
  using (public.has_permission('settings.manage'))
  with check (public.has_permission('settings.manage'));

drop policy if exists "read fto template items" on public.fto_checklist_template_items;
create policy "read fto template items" on public.fto_checklist_template_items
  for select to authenticated using (public.has_permission('fto.checklists.view'));
drop policy if exists "manage fto template items" on public.fto_checklist_template_items;
create policy "manage fto template items" on public.fto_checklist_template_items
  for all to authenticated
  using (public.has_permission('settings.manage'))
  with check (public.has_permission('settings.manage'));

drop policy if exists "read fto checklists" on public.fto_cadet_checklists;
create policy "read fto checklists" on public.fto_cadet_checklists
  for select to authenticated using (public.has_permission('fto.checklists.view'));
drop policy if exists "manage fto checklists" on public.fto_cadet_checklists;
create policy "manage fto checklists" on public.fto_cadet_checklists
  for all to authenticated
  using (public.has_permission('fto.checklists.manage'))
  with check (public.has_permission('fto.checklists.manage'));

drop policy if exists "read fto checklist items" on public.fto_checklist_items;
create policy "read fto checklist items" on public.fto_checklist_items
  for select to authenticated
  using (exists (select 1 from public.fto_cadet_checklists c
                 where c.id = checklist_id and public.has_permission('fto.checklists.view')));
drop policy if exists "manage fto checklist items" on public.fto_checklist_items;
create policy "manage fto checklist items" on public.fto_checklist_items
  for all to authenticated
  using (public.has_permission('fto.checklists.manage'))
  with check (public.has_permission('fto.checklists.manage'));
