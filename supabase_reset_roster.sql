-- supabase_reset_roster.sql
-- Removes every personnel record created by supabase_roster_import.sql,
-- any personnel record with no callsign, their auth accounts, and
-- imported vacant slots. Re-run supabase_roster_import.sql afterwards
-- to rebuild the roster fresh from the CSVs. Manually created records
-- (non off-/cad- import ids) are NOT touched.
begin;

-- id list of everything the importer created (regular table: the SQL
-- editor does not preserve temp tables between statements)
drop table if exists public._reset_pids;
create table public._reset_pids (id text primary key);
insert into _reset_pids values ('cad-603');
insert into _reset_pids values ('cad-608');
insert into _reset_pids values ('cad-601');
insert into _reset_pids values ('cad-604');
insert into _reset_pids values ('cad-602');
insert into _reset_pids values ('cad-609');
insert into _reset_pids values ('off-103');
insert into _reset_pids values ('off-alan-garner');
insert into _reset_pids values ('off-albo-vega');
insert into _reset_pids values ('off-501');
insert into _reset_pids values ('off-anthony-mendez');
insert into _reset_pids values ('off-beau-montai');
insert into _reset_pids values ('off-209');
insert into _reset_pids values ('off-521');
insert into _reset_pids values ('off-brayden-king');
insert into _reset_pids values ('off-bruno-krueger');
insert into _reset_pids values ('off-connor-mitchell');
insert into _reset_pids values ('off-conor-mitchell');
insert into _reset_pids values ('off-cue-von');
insert into _reset_pids values ('off-202');
insert into _reset_pids values ('off-101');
insert into _reset_pids values ('off-eric-cartman');
insert into _reset_pids values ('off-104');
insert into _reset_pids values ('off-307');
insert into _reset_pids values ('off-garry-mccoxmen');
insert into _reset_pids values ('off-hugh-hewitt');
insert into _reset_pids values ('off-503');
insert into _reset_pids values ('off-106');
insert into _reset_pids values ('off-205');
insert into _reset_pids values ('off-jeff-watkinss');
insert into _reset_pids values ('off-john-sumothe');
insert into _reset_pids values ('off-johnny-sins');
insert into _reset_pids values ('off-105');
insert into _reset_pids values ('off-401');
insert into _reset_pids values ('off-523');
insert into _reset_pids values ('off-502');
insert into _reset_pids values ('off-208');
insert into _reset_pids values ('off-max-lengle');
insert into _reset_pids values ('off-201');
insert into _reset_pids values ('off-522');
insert into _reset_pids values ('off-207');
insert into _reset_pids values ('off-sav-taylor');
insert into _reset_pids values ('off-204');
insert into _reset_pids values ('off-thomas-badger');
insert into _reset_pids values ('off-206');
insert into _reset_pids values ('off-524');
insert into _reset_pids values ('off-302');

-- also catch any roster personnel with no callsign (stub records)
insert into _reset_pids
select id from public.personnel where callsign = '' and kind = 'officer'
on conflict do nothing;

-- null out non-cascading references first
update public.personnel set supervisor_id = null
where supervisor_id in (select id from _reset_pids);
update public.training_records set instructor_id = null
where instructor_id in (select id from _reset_pids);
update public.cadet_records set fto_id = null
where fto_id in (select id from _reset_pids);
delete from public.disciplinary_records
where personnel_id in (select id from _reset_pids);
delete from public.personnel_action_requests
where subject_id in (select id from _reset_pids);

-- personnel delete cascades: private fields, memberships, career events,
-- cadet records, documents, training, PAR-linked module rows, FTO,
-- trainee queue, separation events, certifications, performance,
-- LOA history, HR notes, access grants
delete from public.personnel
where id in (select id from _reset_pids);

-- vacant slots created by the importer
delete from public.vacant_positions
where id like 'vac-officer-%' or id like 'vac-cadet-%';

-- auth accounts + profiles for @sasp17th.com roster logins
delete from auth.users where email like '%@sasp17th.com';

drop table public._reset_pids;
commit;

-- Next step: re-run supabase_roster_import.sql to rebuild from the CSVs.