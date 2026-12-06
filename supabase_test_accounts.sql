-- supabase_test_accounts.sql
-- Standalone TEST personnel + login accounts for exercising every tier.
-- Run AFTER supabase_roster_import.sql. Remove them any time with
-- supabase_test_cleanup.sql.
--
-- Password for ALL accounts: test1234
-- Emails use @sasp.test so roster resets don't touch them — but
-- supabase_full_reset.sql deletes all auth.users + personnel, so re-run
-- this file after a full reset.

begin;

-- ─── Test personnel ───
insert into public.personnel (id, kind, callsign, full_name, rank, position, join_date, status, supervisor_id, created_at, updated_at) values
  ('test-cadet',        'cadet',   'T-601', 'Test Cadet',        'Cadet',     '',             '2026-01-01', 'Cadet',     null, now(), now()),
  ('test-trooper',      'officer', 'T-101', 'Test Trooper',      'Trooper',   '',             '2026-01-01', 'Active',    null, now(), now()),
  ('test-corporal',     'officer', 'T-102', 'Test Corporal',     'Corporal',  '',             '2026-01-01', 'Active',    null, now(), now()),
  ('test-sergeant',     'officer', 'T-103', 'Test Sergeant',     'Sergeant',  '',             '2026-01-01', 'Active',    null, now(), now()),
  ('test-highcommand',  'officer', 'T-104', 'Test High Command', 'Captain',   'High Command','2026-01-01', 'Active',    null, now(), now()),
  ('test-leadcommand',  'officer', 'T-105', 'Test Lead Command', 'Commander', 'Lead Command','2026-01-01', 'Active',    null, now(), now())

on conflict (id) do update set full_name = excluded.full_name, rank = excluded.rank, position = excluded.position, status = excluded.status, updated_at = now();

insert into public.personnel_private (personnel_id, email, phone, discord_username, notes, source_notes, updated_at) values
  ('test-cadet',       '', '', '', 'Test account — safe to delete', 'test', now()),
  ('test-trooper',     '', '', '', 'Test account — safe to delete', 'test', now()),
  ('test-corporal',    '', '', '', 'Test account — safe to delete', 'test', now()),
  ('test-sergeant',    '', '', '', 'Test account — safe to delete', 'test', now()),
  ('test-highcommand', '', '', '', 'Test account — safe to delete', 'test', now()),
  ('test-leadcommand', '', '', '', 'Test account — safe to delete', 'test', now())
on conflict (personnel_id) do nothing;

insert into public.cadet_records (id, personnel_id, fto_id, started_on, progress, graduation_date, graduated) values
  ('cr-test-cadet', 'test-cadet', null, '2026-01-01', null, null, false)
on conflict (id) do nothing;

-- ─── Auth accounts + profiles ───
-- cadet@sasp.test -> test-cadet, viewer (PARs limited to Transfer/Resignation/Other)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'cadet@sasp.test', crypt('test1234', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001',
  jsonb_build_object('sub', 'a1000000-0000-4000-8000-000000000001', 'email', 'cadet@sasp.test'), 'email', now(), now(), now())
on conflict do nothing;
insert into public.user_profiles (user_id, display_name, role, personnel_id, created_at) values
  ('a1000000-0000-4000-8000-000000000001', 'Test Cadet', 'viewer', 'test-cadet', now())
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role, personnel_id = excluded.personnel_id;

-- trooper@sasp.test -> test-trooper, viewer
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
  'trooper@sasp.test', crypt('test1234', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), 'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000002',
  jsonb_build_object('sub', 'a1000000-0000-4000-8000-000000000002', 'email', 'trooper@sasp.test'), 'email', now(), now(), now())
on conflict do nothing;
insert into public.user_profiles (user_id, display_name, role, personnel_id, created_at) values
  ('a1000000-0000-4000-8000-000000000002', 'Test Trooper', 'viewer', 'test-trooper', now())
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role, personnel_id = excluded.personnel_id;

-- corp@sasp.test -> test-corporal, supervisor (corps review PARs)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
  'corp@sasp.test', crypt('test1234', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), 'a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000003',
  jsonb_build_object('sub', 'a1000000-0000-4000-8000-000000000003', 'email', 'corp@sasp.test'), 'email', now(), now(), now())
on conflict do nothing;
insert into public.user_profiles (user_id, display_name, role, personnel_id, created_at) values
  ('a1000000-0000-4000-8000-000000000003', 'Test Corporal', 'supervisor', 'test-corporal', now())
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role, personnel_id = excluded.personnel_id;

-- sgt@sasp.test -> test-sergeant, supervisor (PAR review, trooper hours)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated',
  'sgt@sasp.test', crypt('test1234', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), 'a1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000004',
  jsonb_build_object('sub', 'a1000000-0000-4000-8000-000000000004', 'email', 'sgt@sasp.test'), 'email', now(), now(), now())
on conflict do nothing;
insert into public.user_profiles (user_id, display_name, role, personnel_id, created_at) values
  ('a1000000-0000-4000-8000-000000000004', 'Test Sergeant', 'supervisor', 'test-sergeant', now())
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role, personnel_id = excluded.personnel_id;

-- highcommand@sasp.test -> test-highcommand, high_command (all except Applications/Blacklist)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated',
  'highcommand@sasp.test', crypt('test1234', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), 'a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000005',
  jsonb_build_object('sub', 'a1000000-0000-4000-8000-000000000005', 'email', 'highcommand@sasp.test'), 'email', now(), now(), now())
on conflict do nothing;
insert into public.user_profiles (user_id, display_name, role, personnel_id, created_at) values
  ('a1000000-0000-4000-8000-000000000005', 'Test High Command', 'high_command', 'test-highcommand', now())
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role, personnel_id = excluded.personnel_id;

-- leadcommand@sasp.test -> test-leadcommand, command (everything)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated',
  'leadcommand@sasp.test', crypt('test1234', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}', now(), now(), '', '', '', '')
on conflict (id) do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (gen_random_uuid(), 'a1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000006',
  jsonb_build_object('sub', 'a1000000-0000-4000-8000-000000000006', 'email', 'leadcommand@sasp.test'), 'email', now(), now(), now())
on conflict do nothing;
insert into public.user_profiles (user_id, display_name, role, personnel_id, created_at) values
  ('a1000000-0000-4000-8000-000000000006', 'Test Lead Command', 'command', 'test-leadcommand', now())
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role, personnel_id = excluded.personnel_id;

commit;

-- Accounts (password: test1234 for all):
--   cadet@sasp.test        viewer        Test Cadet        — cadet PAR restrictions, cadet dossier
--   trooper@sasp.test      viewer        Test Trooper      — basic self-service
--   corp@sasp.test         supervisor    Test Corporal     — PAR review like NCOs
--   sgt@sasp.test          supervisor    Test Sergeant     — PAR Overview/review, trooper hours
--   highcommand@sasp.test  high_command  Test High Command — all except Applications/Blacklist
--   leadcommand@sasp.test  command       Test Lead Command — full access
