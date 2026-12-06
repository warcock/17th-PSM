-- ═══════════════════════════════════════════════════════════════════════════
-- SASP Personnel Management System — Lead Command access
-- Grants every catalog permission to the 'command' role (Lead Command).
-- Apply AFTER supabase_v2_foundation.sql (and after the roster import is fine
-- too — rules are role-scoped, not user-scoped).
-- Existing explicit DENY rules for 'command' are preserved (do nothing on
-- conflict); remove a grant here or add a deny rule to restrict again.
-- ═══════════════════════════════════════════════════════════════════════════

insert into public.permission_rules (permission_key, scope_type, scope_value, allowed, note)
select p.key, 'role', 'command', true, 'Lead Command — full access baseline'
from public.permissions p
on conflict (permission_key, scope_type, scope_value) do nothing;
