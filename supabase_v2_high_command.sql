-- ═══════════════════════════════════════════════════════════════════════════
-- SASP Personnel Management System — High Command tier
-- Adds the 'high_command' role between 'command' (Lead Command) and
-- 'supervisor'. High Command holds every permission EXCEPT the recruitment
-- decision functions: applications.* and blacklist.*.
-- Apply AFTER supabase_v2_command_access.sql.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Allow the new role value ────────────────────────────────────────────────

alter table public.user_profiles drop constraint if exists user_profiles_role_check;
alter table public.user_profiles
  add constraint user_profiles_role_check
  check (role in ('viewer','supervisor','high_command','command','admin'));

-- ─── Role hierarchy: admin > command (Lead) > high_command > supervisor > viewer

create or replace function public.role_rank(r text)
returns int language sql immutable as
$$ select case r
     when 'admin' then 4
     when 'command' then 3
     when 'high_command' then 2
     when 'supervisor' then 1
     else 0 end $$;

-- ─── Grants: everything except applications.* and blacklist.* ────────────────

insert into public.permission_rules (permission_key, scope_type, scope_value, allowed, note)
select p.key, 'role', 'high_command', true, 'High Command — all except applications/blacklist'
from public.permissions p
where p.key not in (
  'applications.view', 'applications.review', 'applications.manage',
  'blacklist.view', 'blacklist.manage'
)
on conflict (permission_key, scope_type, scope_value) do nothing;
