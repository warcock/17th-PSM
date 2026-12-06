-- ═══════════════════════════════════════════════════════════════════════════
-- SASP Personnel Management System — Schema v2: Personnel dossier expansion
-- Apply AFTER supabase_schema.sql and supabase_v2_foundation.sql.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Record-level access grants ──────────────────────────────────────────────
-- Explicit per-personnel access grants for users who are not self / HR / IA /
-- Lead Command. This is the "unless explicitly granted" escape hatch.

create table if not exists public.personnel_access_grants (
  id uuid primary key default gen_random_uuid(),
  personnel_id text not null references public.personnel(id) on delete cascade,
  grantee_user_id uuid,
  grantee_personnel_id text references public.personnel(id) on delete cascade,
  access text not null default 'view' check (access in ('view','personal','edit')),
  granted_by uuid,
  note text not null default '',
  created_at timestamptz not null default now(),
  check (grantee_user_id is not null or grantee_personnel_id is not null)
);
create index if not exists pag_personnel_idx on public.personnel_access_grants(personnel_id);
create index if not exists pag_grantee_idx on public.personnel_access_grants(grantee_user_id, grantee_personnel_id);

-- Access levels, lowest to highest. 'personal' covers private contact fields,
-- internal notes, HR/IA-relevant data. 'edit' covers modifying the record.
create or replace function public.access_rank(l text)
returns int language sql immutable as
$$ select case l when 'view' then 1 when 'personal' then 2 when 'edit' then 3 else 0 end $$;

-- subdivisions that count as HR / IA for record privacy purposes.
create or replace function public.is_hr_or_ia_member()
returns boolean language sql stable security definer set search_path = public as
$$ select exists (
     select 1
     from public.subdivision_memberships m
     join public.subdivisions s on s.id = m.subdivision_id
     where m.personnel_id = public.current_personnel_id()
       and m.ended_on is null
       and lower(s.name) in ('hr','human resources','ia','internal affairs')
   ) $$;

-- Core record-access check used by RLS and the dossier UI.
--   target  = personnel.id being accessed
--   level   = 'view' | 'personal' | 'edit'
-- Default policy: self, HR, IA, Lead Command (role 'command'), admins, and
-- explicit grants. Supervisors do NOT get automatic access.
create or replace function public.has_personnel_access(target text, level text default 'view')
returns boolean language plpgsql stable security definer set search_path = public as
$$
declare
  v_uid uuid := auth.uid();
  v_pid text := public.current_personnel_id();
  v_need int := public.access_rank(level);
  v_grant int;
begin
  if v_uid is null then return false; end if;
  if public.current_role() = 'admin' then return true; end if;
  -- self: own permitted information (view + personal, not edit)
  if target = v_pid then
    return v_need <= public.access_rank('personal');
  end if;
  -- Lead Command
  if public.current_role() = 'command' then return true; end if;
  -- HR / IA subdivision members
  if public.is_hr_or_ia_member() then return v_need <= public.access_rank('personal'); end if;
  -- global personal-info permission acts as a personal-level grant
  if v_need <= public.access_rank('personal') and public.has_permission('personnel.personal') then
    return true;
  end if;
  -- explicit grants (user or linked personnel), best matching level wins
  select max(public.access_rank(g.access)) into v_grant
  from public.personnel_access_grants g
  where g.personnel_id = target
    and (g.grantee_user_id = v_uid or (v_pid is not null and g.grantee_personnel_id = v_pid));
  return coalesce(v_grant, 0) >= v_need;
end $$;

-- Sensitive personal fields are moved OUT of `personnel` into this dedicated
-- table. Row-level security on personnel cannot hide individual columns, and
-- column privileges cannot distinguish admins from ordinary users — a separate
-- table gated by has_personnel_access() is the only reliable enforcement.
create table if not exists public.personnel_private (
  personnel_id text primary key references public.personnel(id) on delete cascade,
  email text not null default '',
  phone text not null default '',
  discord_username text not null default '',
  notes text not null default '',
  source_notes text not null default '',
  updated_at timestamptz not null default now()
);

-- one-time migration of existing values
insert into public.personnel_private (personnel_id, email, phone, discord_username, notes, source_notes)
select id, email, phone, discord_username, notes, source_notes from public.personnel
on conflict (personnel_id) do nothing;

alter table public.personnel
  drop column if exists email,
  drop column if exists phone,
  drop column if exists discord_username,
  drop column if exists notes,
  drop column if exists source_notes;

-- ─── Employee history (extends career_events) ────────────────────────────────
-- career_events already stores the timeline; add the fields the spec requires:
-- previous/new rank or assignment, issuing authority, and PAR linkage.

alter table public.career_events
  add column if not exists previous_detail text not null default '',
  add column if not exists new_detail text not null default '',
  add column if not exists authority text not null default '',
  add column if not exists par_id text references public.personnel_action_requests(id) on delete set null;

create index if not exists career_par_idx on public.career_events(par_id);

-- ─── Certifications ──────────────────────────────────────────────────────────

create table if not exists public.certification_types (
  id text primary key,
  name text not null unique,
  description text not null default '',
  requires_expiry boolean not null default false,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

insert into public.certification_types (id, name, description, sort) values
  ('academy',   'Academy Certification', 'Completion of the SASP academy program.',        10),
  ('fto',       'FTO Certification',     'Certification to supervise cadets in training.', 20),
  ('interview', 'Interview Certification','Certification to conduct applicant interviews.',30)
on conflict (id) do nothing;

create table if not exists public.personnel_certifications (
  id uuid primary key default gen_random_uuid(),
  personnel_id text not null references public.personnel(id) on delete cascade,
  certification_type_id text not null references public.certification_types(id),
  custom_name text not null default '',          -- used when type is 'custom'
  status text not null default 'not_started'
    check (status in ('not_started','in_progress','completed','expired','revoked')),
  completed_on date,
  issued_by text not null default '',
  expires_on date,
  document_name text not null default '',
  notes text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (personnel_id, certification_type_id)
);
create index if not exists pcerts_personnel_idx on public.personnel_certifications(personnel_id);

-- allow ad-hoc certification types
alter table public.certification_types drop constraint if exists certification_types_id_check;

-- ─── Performance & personnel-action history ─────────────────────────────────
-- One chronological table for reviews, evaluations, commendations. PARs are
-- already stored in personnel_action_requests and are merged in at display
-- time via par_id — no duplication.

create table if not exists public.personnel_performance_records (
  id uuid primary key default gen_random_uuid(),
  personnel_id text not null references public.personnel(id) on delete cascade,
  record_type text not null
    check (record_type in ('performance_review','supervisor_evaluation','cadet_review','commendation')),
  record_date date not null default current_date,
  submitted_by text not null default '',
  description text not null default '',
  outcome text not null default '',
  par_id text references public.personnel_action_requests(id) on delete set null,
  document_name text not null default '',
  restricted boolean not null default true,   -- supervisor evals / reviews are sensitive
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists pperf_personnel_idx on public.personnel_performance_records(personnel_id, record_date desc);

-- ─── Leave of absence history ────────────────────────────────────────────────
-- Mirrors approved LOA PARs; rows are created/updated by the PAR workflow and
-- preserved after return. Never deleted.

create table if not exists public.personnel_loa_history (
  id uuid primary key default gen_random_uuid(),
  personnel_id text not null references public.personnel(id) on delete cascade,
  par_id text references public.personnel_action_requests(id) on delete set null,
  request_date date not null default current_date,
  start_date date,
  expected_return date,
  actual_return date,
  reason text not null default '',
  approved_by text not null default '',
  status text not null default 'requested'
    check (status in ('requested','approved','active','returned','denied','cancelled')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ploa_personnel_idx on public.personnel_loa_history(personnel_id, request_date desc);

-- ─── HR notes (private) ──────────────────────────────────────────────────────

create table if not exists public.hr_notes (
  id uuid primary key default gen_random_uuid(),
  personnel_id text not null references public.personnel(id) on delete cascade,
  body text not null,
  author_name text not null default '',
  author_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hrnotes_personnel_idx on public.hr_notes(personnel_id, created_at desc);

create table if not exists public.hr_note_revisions (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.hr_notes(id) on delete cascade,
  body text not null,
  edited_by uuid,
  edited_by_name text not null default '',
  edited_at timestamptz not null default now()
);
create index if not exists hrrev_note_idx on public.hr_note_revisions(note_id);

-- ─── Row Level Security ──────────────────────────────────────────────────────

alter table public.personnel_private enable row level security;
alter table public.personnel_access_grants enable row level security;
alter table public.certification_types enable row level security;
alter table public.personnel_certifications enable row level security;
alter table public.personnel_performance_records enable row level security;
alter table public.personnel_loa_history enable row level security;
alter table public.hr_notes enable row level security;
alter table public.hr_note_revisions enable row level security;

-- Private fields: personal-level record access to read, edit access to write.
drop policy if exists "read personnel private" on public.personnel_private;
create policy "read personnel private" on public.personnel_private
  for select to authenticated using (public.has_personnel_access(personnel_id, 'personal'));
drop policy if exists "manage personnel private" on public.personnel_private;
create policy "manage personnel private" on public.personnel_private
  for all to authenticated
  using (public.has_permission('personnel.edit') and public.has_personnel_access(personnel_id, 'edit'))
  with check (public.has_permission('personnel.edit') and public.has_personnel_access(personnel_id, 'edit'));

-- Access grants: readable by permission managers, writable likewise.
drop policy if exists "manage access grants" on public.personnel_access_grants;
create policy "manage access grants" on public.personnel_access_grants
  for all to authenticated
  using (public.has_permission('users.manage'))
  with check (public.has_permission('users.manage'));

-- Certification catalog: everyone reads, settings managers write.
drop policy if exists "read cert types" on public.certification_types;
create policy "read cert types" on public.certification_types for select to authenticated using (true);
drop policy if exists "manage cert types" on public.certification_types;
create policy "manage cert types" on public.certification_types
  for all to authenticated
  using (public.has_permission('settings.manage')) with check (public.has_permission('settings.manage'));

-- Certifications: record access to read; personnel.edit + record edit to write.
drop policy if exists "read certifications" on public.personnel_certifications;
create policy "read certifications" on public.personnel_certifications
  for select to authenticated using (public.has_personnel_access(personnel_id, 'view'));
drop policy if exists "manage certifications" on public.personnel_certifications;
create policy "manage certifications" on public.personnel_certifications
  for all to authenticated
  using (public.has_permission('personnel.edit') and public.has_personnel_access(personnel_id, 'edit'))
  with check (public.has_permission('personnel.edit') and public.has_personnel_access(personnel_id, 'edit'));

-- Performance records: record access + personal-level for restricted rows.
drop policy if exists "read performance records" on public.personnel_performance_records;
create policy "read performance records" on public.personnel_performance_records
  for select to authenticated
  using (public.has_personnel_access(personnel_id, 'view')
         and (not restricted or public.has_permission('personnel.personal')));
drop policy if exists "manage performance records" on public.personnel_performance_records;
create policy "manage performance records" on public.personnel_performance_records
  for all to authenticated
  using (public.has_permission('personnel.edit') and public.has_personnel_access(personnel_id, 'edit'))
  with check (public.has_permission('personnel.edit') and public.has_personnel_access(personnel_id, 'edit'));

-- LOA history: PAR reviewers and above.
drop policy if exists "read loa history" on public.personnel_loa_history;
create policy "read loa history" on public.personnel_loa_history
  for select to authenticated
  using (public.has_personnel_access(personnel_id, 'view') and public.has_permission('par.review'));
drop policy if exists "manage loa history" on public.personnel_loa_history;
create policy "manage loa history" on public.personnel_loa_history
  for all to authenticated
  using (public.has_permission('par.manage'))
  with check (public.has_permission('par.manage'));

-- HR notes: strictly permission + record gated. Never visible to ordinary
-- officers — has_personnel_access self-grant only covers the subject's own
-- file, and hr_notes.* permissions are not seeded for self-access.
drop policy if exists "read hr notes" on public.hr_notes;
create policy "read hr_notes" on public.hr_notes
  for select to authenticated
  using (public.has_permission('hr_notes.view') and public.has_personnel_access(personnel_id, 'view'));
drop policy if exists "manage hr notes" on public.hr_notes;
create policy "manage hr notes" on public.hr_notes
  for all to authenticated
  using (public.has_permission('hr_notes.edit'))
  with check (public.has_permission('hr_notes.edit') and public.has_personnel_access(personnel_id, 'view'));
drop policy if exists "read hr revisions" on public.hr_note_revisions;
create policy "read hr revisions" on public.hr_note_revisions
  for select to authenticated
  using (exists (select 1 from public.hr_notes n
                 where n.id = note_id
                   and public.has_permission('hr_notes.view')
                   and public.has_personnel_access(n.personnel_id, 'view')));
drop policy if exists "manage hr revisions" on public.hr_note_revisions;
create policy "manage hr revisions" on public.hr_note_revisions
  for all to authenticated
  using (public.has_permission('hr_notes.edit'))
  with check (public.has_permission('hr_notes.edit'));

-- ─── Tighten existing dossier tables to record-level privacy ────────────────
-- These replace the blanket supervisor+ policies from schema v1.

drop policy if exists "supervisors read career" on public.career_events;
drop policy if exists "supervisors manage career" on public.career_events;
create policy "read career events" on public.career_events
  for select to authenticated
  using (public.has_personnel_access(personnel_id, 'view') or public.has_permission('career.view'));
create policy "manage career events" on public.career_events
  for all to authenticated
  using (public.has_permission('personnel.history_edit'))
  with check (public.has_permission('personnel.history_edit'));

drop policy if exists "supervisors read discipline" on public.disciplinary_records;
drop policy if exists "supervisors manage discipline" on public.disciplinary_records;
create policy "read discipline" on public.disciplinary_records
  for select to authenticated
  using (public.has_permission('discipline.view') and public.has_personnel_access(personnel_id, 'view'));
create policy "manage discipline" on public.disciplinary_records
  for all to authenticated
  using (public.has_permission('discipline.manage'))
  with check (public.has_permission('discipline.manage'));

drop policy if exists "supervisors read docs" on public.personnel_documents;
drop policy if exists "supervisors manage docs" on public.personnel_documents;
create policy "read docs" on public.personnel_documents
  for select to authenticated using (public.has_personnel_access(personnel_id, 'view'));
create policy "manage docs" on public.personnel_documents
  for all to authenticated
  using (public.has_permission('personnel.edit') and public.has_personnel_access(personnel_id, 'edit'))
  with check (public.has_permission('personnel.edit') and public.has_personnel_access(personnel_id, 'edit'));

drop policy if exists "supervisors read training" on public.training_records;
drop policy if exists "supervisors manage training" on public.training_records;
create policy "read training" on public.training_records
  for select to authenticated
  using (public.has_permission('cadets.manage') or public.has_personnel_access(cadet_id, 'view'));
create policy "manage training" on public.training_records
  for all to authenticated
  using (public.has_permission('cadets.manage'))
  with check (public.has_permission('cadets.manage'));

drop policy if exists "supervisors read cadets" on public.cadet_records;
drop policy if exists "supervisors manage cadets" on public.cadet_records;
create policy "read cadets" on public.cadet_records
  for select to authenticated using (public.has_personnel_access(personnel_id, 'view'));
create policy "manage cadets" on public.cadet_records
  for all to authenticated
  using (public.has_permission('cadets.manage'))
  with check (public.has_permission('cadets.manage'));
