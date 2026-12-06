-- supabase_test_cleanup.sql
-- Removes everything created by supabase_test_accounts.sql:
-- the six test personnel (all dependent records cascade), their
-- cadet record, profiles, and auth accounts. Safe to re-run.

begin;

-- clear non-cascading references to test personnel first
update public.personnel set supervisor_id = null
where supervisor_id like 'test-%';
update public.training_records set instructor_id = null
where instructor_id like 'test-%';
update public.cadet_records set fto_id = null
where fto_id like 'test-%';
delete from public.disciplinary_records
where personnel_id like 'test-%';
delete from public.personnel_action_requests
where subject_id like 'test-%';
delete from public.cadet_records
where id like 'cr-test-%' or personnel_id like 'test-%';

-- personnel delete cascades: private fields, memberships, career events,
-- documents, training, PARs-linked module rows, FTO, trainee queue,
-- separations, certifications, performance, LOA, HR notes, access grants
delete from public.personnel where id like 'test-%';

-- profiles + auth accounts for @sasp.test test logins
delete from public.user_profiles where user_id in (
  'a1000000-0000-4000-8000-000000000001',
  'a1000000-0000-4000-8000-000000000002',
  'a1000000-0000-4000-8000-000000000003',
  'a1000000-0000-4000-8000-000000000004',
  'a1000000-0000-4000-8000-000000000005',
  'a1000000-0000-4000-8000-000000000006'
);
delete from auth.users where email like '%@sasp.test';

commit;
