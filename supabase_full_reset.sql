-- supabase_full_reset.sql
-- FULL WIPE: deletes every personnel record, auth account, and all
-- transactional/test data, then you re-run supabase_roster_import.sql
-- to rebuild the roster fresh from the CSVs.
--
-- KEPT (config/seed data, not records):
--   permissions, permission_rules, system_settings, certification_types
--
-- WARNING: this deletes ALL auth.users — every login is recreated by
-- the roster import (@sasp17th.com accounts). Any manually created
-- account will be gone; recreate it in the Supabase dashboard if needed.

begin;

-- applications family (children cascade from applications)
delete from public.applicant_restrictions;
delete from public.applications;

-- FTO templates are config-like but were test-created; cadet reports /
-- checklists die with personnel below
delete from public.fto_checklist_template_items;
delete from public.fto_checklist_templates;

-- standalone transactional tables
-- audit_logs has an immutability trigger — disable it just for this delete
alter table public.audit_logs disable trigger audit_no_delete;
delete from public.audit_logs;
alter table public.audit_logs enable trigger audit_no_delete;
delete from public.trooper_hours;
delete from public.trainee_queue;
delete from public.vacant_positions;
delete from public.par_attachments;
delete from public.par_approvals;
delete from public.personnel_action_requests;
delete from public.disciplinary_records;

-- personnel delete cascades: private fields, subdivision memberships,
-- leadership, career events, cadet records, documents, training,
-- FTO reports + cadet checklists + items, separation events,
-- certifications, performance, LOA history, HR notes + revisions,
-- access grants, trooper_hours
delete from public.personnel;

-- subdivisions (import upserts the CSV ones back)
delete from public.subdivision_memberships;
delete from public.subdivision_leadership;
delete from public.subdivisions;

-- profiles then accounts (import recreates roster logins)
delete from public.user_profiles;
delete from auth.users;

commit;

-- Next step: re-run supabase_roster_import.sql to rebuild everything.
