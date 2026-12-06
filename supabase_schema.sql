-- ═══════════════════════════════════════════════════════════════════════════
-- SASP Personnel Management System — PostgreSQL schema (Supabase)
-- Apply in the Supabase SQL editor. All entity ids are text to preserve
-- imported roster identifiers (e.g. off-101, cad-601).
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ─── Roles & profiles ───────────────────────────────────────────────────────

create table public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'viewer'
    check (role in ('viewer','supervisor','command','admin')),
  created_at timestamptz not null default now()
);

create or replace function public.current_role()
returns text language sql stable security definer set search_path = public as
$$ select coalesce((select role from public.user_profiles where user_id = auth.uid()), 'viewer') $$;

create or replace function public.role_rank(r text)
returns int language sql immutable as
$$ select case r when 'admin' then 3 when 'command' then 2 when 'supervisor' then 1 else 0 end $$;

create or replace function public.has_role(min_role text)
returns boolean language sql stable security definer set search_path = public as
$$ select public.role_rank(public.current_role()) >= public.role_rank(min_role) $$;

-- ─── Personnel ──────────────────────────────────────────────────────────────

create table public.personnel (
  id text primary key,
  kind text not null check (kind in ('officer','cadet')),
  callsign text not null default '',
  full_name text not null,
  rank text not null default '',
  position text not null default '',
  join_date date,
  status text not null default 'Unknown'
    check (status in ('Active','LOA','Suspended','Inactive','Cadet','Graduated','Unknown')),
  discord_username text not null default '',
  email text not null default '',
  phone text not null default '',
  supervisor_id text references public.personnel(id),
  notes text not null default '',
  source_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index personnel_kind_idx on public.personnel(kind);
create index personnel_status_idx on public.personnel(status);
create index personnel_callsign_idx on public.personnel(callsign);

-- ─── Subdivisions ───────────────────────────────────────────────────────────

create table public.subdivisions (
  id text primary key,
  name text not null unique,
  description text not null default '',
  min_rank text not null default '',
  status text not null default 'Active' check (status in ('Active','Inactive','Forming')),
  established_on date,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table public.subdivision_memberships (
  id text primary key,
  subdivision_id text not null references public.subdivisions(id) on delete cascade,
  personnel_id text not null references public.personnel(id) on delete cascade,
  role text not null default 'Member',
  started_on date not null default current_date,
  ended_on date,
  notes text not null default ''
);
create index sub_members_personnel_idx on public.subdivision_memberships(personnel_id);
create index sub_members_sub_idx on public.subdivision_memberships(subdivision_id);

create table public.subdivision_leadership (
  id text primary key,
  subdivision_id text not null references public.subdivisions(id) on delete cascade,
  personnel_id text not null references public.personnel(id) on delete cascade,
  title text not null,
  started_on date not null default current_date,
  ended_on date
);
create index sub_lead_personnel_idx on public.subdivision_leadership(personnel_id);

-- ─── Career & discipline ────────────────────────────────────────────────────

create table public.career_events (
  id text primary key,
  personnel_id text not null references public.personnel(id) on delete cascade,
  type text not null,
  event_date date not null,
  title text not null default '',
  description text not null default '',
  created_by text,
  created_at timestamptz not null default now()
);
create index career_personnel_idx on public.career_events(personnel_id);
create index career_date_idx on public.career_events(event_date desc);

create table public.disciplinary_records (
  id text primary key,
  personnel_id text not null references public.personnel(id),
  record_number text not null unique,
  action_type text not null,
  severity text not null check (severity in ('Minor','Moderate','Major','Critical')),
  description text not null default '',
  issued_by text not null default '',
  issued_on date not null default current_date,
  status text not null default 'Active'
    check (status in ('Active','Appealed','Overturned','Expired','Resolved')),
  notes text not null default '',
  appeal jsonb,
  created_at timestamptz not null default now()
);
create index discipline_personnel_idx on public.disciplinary_records(personnel_id);

-- ─── Documents & training ───────────────────────────────────────────────────

create table public.personnel_documents (
  id text primary key,
  personnel_id text not null references public.personnel(id) on delete cascade,
  name text not null,
  kind text not null default 'document'
    check (kind in ('document','training','review','par','evidence','other')),
  size text not null default '—',
  notes text not null default '',
  uploaded_at timestamptz not null default now()
);
create index docs_personnel_idx on public.personnel_documents(personnel_id);

create table public.training_records (
  id text primary key,
  cadet_id text not null references public.personnel(id) on delete cascade,
  instructor_id text references public.personnel(id),
  training_date date not null default current_date,
  category text not null,
  result text not null default '',
  notes text not null default ''
);
create index training_cadet_idx on public.training_records(cadet_id);

create table public.cadet_records (
  id text primary key,
  personnel_id text not null unique references public.personnel(id) on delete cascade,
  fto_id text references public.personnel(id),
  started_on date,
  progress numeric,
  graduation_date date,
  graduated boolean not null default false
);

-- ─── PAR system ─────────────────────────────────────────────────────────────

create table public.personnel_action_requests (
  id text primary key,
  ref text not null unique,
  type text not null
    check (type in ('loa','transfer','resignation','promotion','demotion','termination','other')),
  subject_id text not null references public.personnel(id),
  requester_id text,
  requester_name text not null default '',
  status text not null default 'draft'
    check (status in ('draft','submitted','under_review','info_requested','approved','rejected','withdrawn','completed')),
  fields jsonb not null default '{}'::jsonb,
  reason text not null default '',
  comments text not null default '',
  submitted_at timestamptz,
  decided_at timestamptz,
  decided_by text,
  decision_note text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index par_status_idx on public.personnel_action_requests(status);
create index par_subject_idx on public.personnel_action_requests(subject_id);

create table public.par_approvals (
  id text primary key,
  par_id text not null references public.personnel_action_requests(id) on delete cascade,
  actor text not null,
  action text not null,
  note text not null default '',
  at timestamptz not null default now(),
  level int not null default 1
);
create index par_approvals_par_idx on public.par_approvals(par_id);

create table public.par_attachments (
  id text primary key,
  par_id text not null references public.personnel_action_requests(id) on delete cascade,
  name text not null,
  size text not null default '—',
  uploaded_at timestamptz not null default now()
);
create index par_attachments_par_idx on public.par_attachments(par_id);

-- ─── Vacancies, audit, settings ─────────────────────────────────────────────

create table public.vacant_positions (
  id text primary key,
  callsign text not null default '',
  rank text not null default '',
  subdivision text not null default '',
  status text not null default 'Vacant',
  notes text not null default ''
);

create table public.audit_logs (
  id text primary key,
  actor text not null default '',
  action text not null,
  entity text not null,
  entity_id text,
  summary text not null default '',
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
create index audit_at_idx on public.audit_logs(at desc);

create table public.system_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ─── Row Level Security ─────────────────────────────────────────────────────

alter table public.user_profiles enable row level security;
alter table public.personnel enable row level security;
alter table public.subdivisions enable row level security;
alter table public.subdivision_memberships enable row level security;
alter table public.subdivision_leadership enable row level security;
alter table public.career_events enable row level security;
alter table public.disciplinary_records enable row level security;
alter table public.personnel_documents enable row level security;
alter table public.training_records enable row level security;
alter table public.cadet_records enable row level security;
alter table public.personnel_action_requests enable row level security;
alter table public.par_approvals enable row level security;
alter table public.par_attachments enable row level security;
alter table public.vacant_positions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_settings enable row level security;

-- Personnel: everyone signed in may read; supervisors+ may write.
create policy "read personnel" on public.personnel for select to authenticated using (true);
create policy "manage personnel" on public.personnel for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));

-- Subdivisions & membership: read for all, manage at command level.
create policy "read subdivisions" on public.subdivisions for select to authenticated using (true);
create policy "manage subdivisions" on public.subdivisions for all to authenticated
  using (public.has_role('command')) with check (public.has_role('command'));
create policy "read memberships" on public.subdivision_memberships for select to authenticated using (true);
create policy "manage memberships" on public.subdivision_memberships for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));
create policy "read leadership" on public.subdivision_leadership for select to authenticated using (true);
create policy "manage leadership" on public.subdivision_leadership for all to authenticated
  using (public.has_role('command')) with check (public.has_role('command'));

-- Career events: supervisors+ read/write.
create policy "supervisors read career" on public.career_events for select to authenticated
  using (public.has_role('supervisor'));
create policy "supervisors manage career" on public.career_events for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));

-- Discipline: supervisors+ only.
create policy "supervisors read discipline" on public.disciplinary_records for select to authenticated
  using (public.has_role('supervisor'));
create policy "supervisors manage discipline" on public.disciplinary_records for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));

-- Documents: supervisors+.
create policy "supervisors read docs" on public.personnel_documents for select to authenticated
  using (public.has_role('supervisor'));
create policy "supervisors manage docs" on public.personnel_documents for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));

-- Training & cadets: supervisors+.
create policy "supervisors read training" on public.training_records for select to authenticated
  using (public.has_role('supervisor'));
create policy "supervisors manage training" on public.training_records for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));
create policy "supervisors read cadets" on public.cadet_records for select to authenticated
  using (public.has_role('supervisor'));
create policy "supervisors manage cadets" on public.cadet_records for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));

-- PARs: supervisors may create drafts/submit; command+ review/approve/complete.
create policy "read own pars" on public.personnel_action_requests for select to authenticated
  using (public.has_role('supervisor') or requester_name = public.current_role());
create policy "supervisors manage pars" on public.personnel_action_requests for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));
create policy "read par approvals" on public.par_approvals for select to authenticated using (true);
create policy "manage par approvals" on public.par_approvals for all to authenticated
  using (public.has_role('command')) with check (public.has_role('command'));
create policy "read par attachments" on public.par_attachments for select to authenticated using (true);
create policy "manage par attachments" on public.par_attachments for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));

-- Vacancies: read all, manage supervisors+.
create policy "read vacancies" on public.vacant_positions for select to authenticated using (true);
create policy "manage vacancies" on public.vacant_positions for all to authenticated
  using (public.has_role('supervisor')) with check (public.has_role('supervisor'));

-- Audit: supervisors+ read, everyone may append their own entries.
create policy "supervisors read audit" on public.audit_logs for select to authenticated
  using (public.has_role('supervisor'));
create policy "append audit" on public.audit_logs for insert to authenticated with check (true);

-- Settings: read all authenticated, admin write.
create policy "read settings" on public.system_settings for select to authenticated using (true);
create policy "admin manage settings" on public.system_settings for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- Profiles: own row readable; admin manages all.
create policy "read own profile" on public.user_profiles for select to authenticated
  using (user_id = auth.uid() or public.has_role('command'));
create policy "admin manage profiles" on public.user_profiles for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- ─── Integrity triggers ─────────────────────────────────────────────────────
-- Prevent clients from updating their own role or deleting audit logs.

create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if auth.uid() is not null and auth.uid() <> old.user_id and public.current_role() <> 'admin' then
    raise exception 'only admins may change roles';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.user_profiles
  for each row execute function public.guard_profile_role();

create or replace function public.guard_audit_immutable()
returns trigger language plpgsql as
$$ begin
  raise exception 'audit logs are immutable';
end $$;

create trigger audit_no_delete before delete on public.audit_logs
  for each row execute function public.guard_audit_immutable();
create trigger audit_no_update before update on public.audit_logs
  for each row execute function public.guard_audit_immutable();

-- NOTE: For stronger guarantees, write audit_logs from a trusted server-side
-- process or SECURITY DEFINER triggers rather than client inserts.
