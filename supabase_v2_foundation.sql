-- ═══════════════════════════════════════════════════════════════════════════
-- SASP Personnel Management System — Schema v2: Foundation
-- Configurable permission matrix + profile/personnel linkage.
-- Apply AFTER supabase_schema.sql in the Supabase SQL editor.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Profile ↔ personnel linkage ─────────────────────────────────────────────
-- Links an auth user to their personnel record so permissions can resolve
-- rank, subdivision membership (e.g. FTO), and self-access.

alter table public.user_profiles
  add column if not exists personnel_id text references public.personnel(id) on delete set null;

create index if not exists user_profiles_personnel_idx on public.user_profiles(personnel_id);

-- ─── Permission catalog ──────────────────────────────────────────────────────
-- The fixed set of granular permissions the system understands. Admins cannot
-- delete keys that policies depend on, but the catalog is data, not code.

create table if not exists public.permissions (
  key text primary key,
  label text not null,
  description text not null default '',
  category text not null default 'General',
  sort int not null default 0
);

insert into public.permissions (key, label, description, category, sort) values
  ('dashboard.view',        'View dashboard',            'Access the command overview page.',                          'Command',        10),
  ('personnel.view',        'View personnel files',      'Open personnel dossiers and the personnel archive.',         'Personnel',      20),
  ('personnel.edit',        'Edit personnel files',      'Modify personnel records and dossier fields.',               'Personnel',      21),
  ('personnel.personal',    'View personal information',  'View private personal information on a record.',            'Personnel',      22),
  ('personnel.history_edit','Edit employee history',     'Add or amend career/history timeline events.',              'Personnel',      23),
  ('discipline.view',       'View disciplinary records',  'Read disciplinary history on personnel records.',           'Personnel',      24),
  ('discipline.manage',     'Manage disciplinary records','Create, edit, and resolve disciplinary records.',            'Personnel',      25),
  ('hr_notes.view',         'View HR notes',              'Read internal HR notes on personnel records.',              'Personnel',      26),
  ('hr_notes.edit',         'Edit HR notes',              'Create and modify internal HR notes.',                      'Personnel',      27),
  ('par.submit',            'Submit PARs',                'Create and submit personnel action requests.',              'PARs',            30),
  ('par.review',            'Review PARs',                'Review submitted PARs and request information.',            'PARs',            31),
  ('par.approve',           'Approve PARs',               'Approve or reject PARs.',                                  'PARs',            32),
  ('par.manage',            'Manage PARs',                'Full PAR administration including completion.',             'PARs',            33),
  ('applications.view',     'View applications',          'Open applicant dossiers and the application queue.',        'Recruitment',     40),
  ('applications.review',   'Review applications',        'Score, comment on, and decide applications.',              'Recruitment',     41),
  ('applications.manage',   'Manage applications',        'Configure application workflow and interviewer assignments.','Recruitment',   42),
  ('trainees.view',         'View trainee list',          'See personnel waiting for field training.',                'Recruitment',     43),
  ('trainees.manage',       'Manage trainee list',        'Add trainees, assign FTOs, and update training status.',   'Recruitment',     44),
  ('blacklist.view',        'View blacklist',             'View interview reapplication restrictions.',                'Recruitment',     45),
  ('blacklist.manage',      'Manage blacklist',           'Create and lift reapplication restrictions.',               'Recruitment',     46),
  ('cadets.manage',         'Manage cadets',              'Edit cadet records and training progress.',                'Training',       50),
  ('fto.reports.view',      'View FTO reports',           'Read field training officer reports.',                     'Training',       51),
  ('fto.reports.manage',    'Manage FTO reports',         'Create and update FTO reports for assigned cadets.',       'Training',       52),
  ('fto.checklists.view',   'View FTO checklists',        'Read per-cadet training checklists.',                     'Training',       53),
  ('fto.checklists.manage', 'Manage FTO checklists',      'Update checklist items for assigned cadets.',              'Training',       54),
  ('practice_tests.view',   'View practice tests',        'Access cadet practice examinations.',                      'Training',       55),
  ('subdivisions.view',     'View subdivisions',          'Browse subdivision structure and membership.',              'Department',     60),
  ('subdivisions.manage',   'Manage subdivisions',        'Create subdivisions and edit membership.',                 'Department',     61),
  ('sops.view',             'View Trooper SOPs',          'Access standard operating procedure documents.',           'Department',     62),
  ('resources.view',        'View resource guide',        'Access the internal resource guide.',                      'Department',     63),
  ('career.view',           'View career activity',       'Browse the department-wide career event feed.',            'Department',     64),
  ('resigned.view',         'View resigned archive',      'Open archived dossiers of resigned personnel.',           'Archives',       70),
  ('resigned.manage',       'Manage resigned archive',    'Archive and reinstate personnel.',                        'Archives',       71),
  ('audit.view',            'View audit log',             'Read the administrative audit log.',                       'Administration', 80),
  ('permissions.manage',    'Manage permissions',         'Edit the permission matrix and role grants.',             'Administration', 81),
  ('users.manage',          'Manage users',               'Link user accounts to personnel and set profile roles.',  'Administration', 82),
  ('settings.manage',       'Manage system settings',     'Change system configuration and catalogs.',                'Administration', 83)
on conflict (key) do nothing;

-- ─── Permission rules (the configurable matrix) ──────────────────────────────
-- A rule grants or denies one permission to a scope:
--   scope_type 'role'        → scope_value is a user_profiles.role
--   scope_type 'subdivision' → scope_value is a subdivisions.id the user's
--                              linked personnel record actively belongs to
--   scope_type 'user'        → scope_value is an auth.users id (uuid text)
--   scope_type 'everyone'    → scope_value is ''
-- Resolution order (first match wins): user > subdivision > role > everyone.
-- Administrators implicitly hold every permission.

create table if not exists public.permission_rules (
  id uuid primary key default gen_random_uuid(),
  permission_key text not null references public.permissions(key) on delete cascade,
  scope_type text not null check (scope_type in ('role','subdivision','user','everyone')),
  scope_value text not null default '',
  allowed boolean not null default true,
  note text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (permission_key, scope_type, scope_value)
);
create index if not exists perm_rules_key_idx on public.permission_rules(permission_key);
create index if not exists perm_rules_scope_idx on public.permission_rules(scope_type, scope_value);

-- ─── Identity helpers ────────────────────────────────────────────────────────

create or replace function public.current_personnel_id()
returns text language sql stable security definer set search_path = public as
$$ select personnel_id from public.user_profiles where user_id = auth.uid() $$;

-- Active subdivision ids for the signed-in user's linked personnel record.
create or replace function public.my_subdivision_ids()
returns setof text language sql stable security definer set search_path = public as
$$
  select subdivision_id from public.subdivision_memberships
  where personnel_id = public.current_personnel_id() and ended_on is null
$$;

-- Is the signed-in user an active member of a given subdivision?
-- Used for FTO-scoped access — membership, not rank, is the gate.
create or replace function public.is_subdivision_member(sub_id text)
returns boolean language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from public.subdivision_memberships
     where subdivision_id = sub_id
       and personnel_id = public.current_personnel_id()
       and ended_on is null
   ) $$;

-- ─── Permission resolution ───────────────────────────────────────────────────

-- All permission keys granted to the current user, honouring the rule matrix.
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
end $$;

-- Single-permission check for use inside RLS policies.
create or replace function public.has_permission(perm text)
returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.my_permissions() p where p = perm) $$;

-- ─── Default grants ──────────────────────────────────────────────────────────
-- Seed the matrix so behaviour matches the previous role tiers until an admin
-- customises it. FTO/subdivision-scoped permissions are intentionally left
-- unseeded — grant them to the FTO subdivision explicitly.

insert into public.permission_rules (permission_key, scope_type, scope_value, allowed, note) values
  ('dashboard.view',      'everyone',    '',           true,  'All signed-in users'),
  ('personnel.view',      'everyone',    '',           true,  'Roster visibility; record privacy tightened in dossier phase'),
  ('personnel.edit',      'role',        'supervisor', true,  ''),
  ('personnel.personal',  'role',        'command',    true,  ''),
  ('personnel.history_edit','role',      'supervisor', true,  ''),
  ('discipline.view',     'role',        'supervisor', true,  ''),
  ('discipline.manage',   'role',        'supervisor', true,  ''),
  ('hr_notes.view',       'role',        'command',    true,  ''),
  ('hr_notes.edit',       'role',        'command',    true,  ''),
  ('par.submit',          'role',        'supervisor', true,  ''),
  ('par.submit',          'role',        'viewer',    true,  'All ranks may submit PARs'),
  ('par.review',          'role',        'supervisor', true,  'Supervisors review submitted PARs'),
  ('par.approve',         'role',        'command',    true,  ''),
  ('par.manage',          'role',        'command',    true,  ''),
  ('applications.view',   'role',        'command',    true,  ''),
  ('applications.review', 'role',        'command',    true,  ''),
  ('applications.manage', 'role',        'admin',      true,  ''),
  ('blacklist.view',      'role',        'command',    true,  ''),
  ('blacklist.manage',    'role',        'command',    true,  ''),
  ('cadets.manage',       'role',        'supervisor', true,  ''),
  ('practice_tests.view', 'everyone',    '',           true,  ''),
  ('subdivisions.view',   'everyone',    '',           true,  ''),
  ('subdivisions.manage', 'role',        'command',    true,  ''),
  ('sops.view',           'everyone',    '',           true,  ''),
  ('resources.view',      'everyone',    '',           true,  ''),
  ('career.view',         'role',        'supervisor', true,  ''),
  ('resigned.view',       'role',        'command',    true,  ''),
  ('resigned.manage',     'role',        'command',    true,  ''),
  ('audit.view',          'role',        'supervisor', true,  ''),
  ('permissions.manage',  'role',        'admin',      true,  ''),
  ('users.manage',        'role',        'admin',      true,  ''),
  ('settings.manage',     'role',        'admin',      true,  '')
on conflict (permission_key, scope_type, scope_value) do nothing;

-- ─── Row Level Security ──────────────────────────────────────────────────────

alter table public.permissions enable row level security;
alter table public.permission_rules enable row level security;

-- Catalog is readable by any signed-in user (the UI needs labels/descriptions).
drop policy if exists "read permissions" on public.permissions;
create policy "read permissions" on public.permissions
  for select to authenticated using (true);
drop policy if exists "admin manage permissions" on public.permissions;
create policy "admin manage permissions" on public.permissions
  for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- Rules are readable so clients can compute UI visibility; writes need the
-- permissions.manage permission (admins always pass).
drop policy if exists "read permission rules" on public.permission_rules;
create policy "read permission rules" on public.permission_rules
  for select to authenticated using (true);
drop policy if exists "manage permission rules" on public.permission_rules;
create policy "manage permission rules" on public.permission_rules
  for all to authenticated
  using (public.has_permission('permissions.manage'))
  with check (public.has_permission('permissions.manage'));

-- Users may update their own profile display name; the existing
-- guard_profile_role trigger still blocks role self-escalation.
drop policy if exists "update own profile" on public.user_profiles;
create policy "update own profile" on public.user_profiles
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─── Access logging helper ───────────────────────────────────────────────────
-- Sensitive reads/writes should call this from SECURITY DEFINER triggers or
-- trusted server code. Client-side audit inserts remain allowed by the
-- existing "append audit" policy.

create or replace function public.log_sensitive_access(
  p_entity text,
  p_entity_id text,
  p_action text default 'view',
  p_summary text default ''
) returns void language plpgsql security definer set search_path = public as
$$ begin
  insert into public.audit_logs (id, actor, action, entity, entity_id, summary)
  values (
    'aud-' || gen_random_uuid()::text,
    coalesce(auth.uid()::text, 'system'),
    p_action,
    p_entity,
    p_entity_id,
    coalesce(nullif(p_summary, ''), p_action || ' ' || p_entity)
  );
end $$;
