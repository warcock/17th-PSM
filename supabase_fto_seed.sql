-- supabase_fto_seed.sql
-- Seeds the standard FTO checklist template: 29 individual training tasks
-- (multi-count tasks expanded into numbered entries) + 4 final ride-along
-- evaluation categories = 33 items total. Idempotent — safe to re-run.
--
-- Requires supabase_v2_fto.sql to have been applied first.

begin;

-- template (fixed id so re-runs replace items cleanly)
insert into public.fto_checklist_templates (id, name, description, active)
values (
  'f1000000-0000-4000-8000-000000000001',
  'FTO Training Tasks',
  'Standard field training checklist: 29 individual tasks plus the final ride-along evaluation (4 categories, 10 pts each, 70% to pass).',
  true
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  active = excluded.active;

delete from public.fto_checklist_template_items
where template_id = 'f1000000-0000-4000-8000-000000000001';

insert into public.fto_checklist_template_items (template_id, label, sort) values
  -- FTO Training Tasks · 28 individual tasks
  ('f1000000-0000-4000-8000-000000000001', 'MDT Usage', 1),
  ('f1000000-0000-4000-8000-000000000001', '1-Hour Shadow Ride Along #1', 2),
  ('f1000000-0000-4000-8000-000000000001', '1-Hour Shadow Ride Along #2', 3),
  ('f1000000-0000-4000-8000-000000000001', 'Incident Report #1', 4),
  ('f1000000-0000-4000-8000-000000000001', 'Incident Report #2', 5),
  ('f1000000-0000-4000-8000-000000000001', 'Incident Report #3', 6),
  ('f1000000-0000-4000-8000-000000000001', 'Incident Report #4', 7),
  ('f1000000-0000-4000-8000-000000000001', 'Use of Force', 8),
  ('f1000000-0000-4000-8000-000000000001', '10-80 Vehicle Pursuits #1', 9),
  ('f1000000-0000-4000-8000-000000000001', '10-80 Vehicle Pursuits #2', 10),
  ('f1000000-0000-4000-8000-000000000001', '10-80 Vehicle Pursuits #3', 11),
  ('f1000000-0000-4000-8000-000000000001', 'PIT Procedure', 12),
  ('f1000000-0000-4000-8000-000000000001', '10-70 Foot Pursuits #1', 13),
  ('f1000000-0000-4000-8000-000000000001', '10-70 Foot Pursuits #2', 14),
  ('f1000000-0000-4000-8000-000000000001', '10-70 Foot Pursuits #3', 15),
  ('f1000000-0000-4000-8000-000000000001', '10-11 Traffic Stops #1', 16),
  ('f1000000-0000-4000-8000-000000000001', '10-11 Traffic Stops #2', 17),
  ('f1000000-0000-4000-8000-000000000001', '10-11 Traffic Stops #3', 18),
  ('f1000000-0000-4000-8000-000000000001', 'Robbery/Heist Lead #1', 19),
  ('f1000000-0000-4000-8000-000000000001', 'Robbery/Heist Lead #2', 20),
  ('f1000000-0000-4000-8000-000000000001', 'Hostage Management', 21),
  ('f1000000-0000-4000-8000-000000000001', 'Lawyer Procedures / Cell Side', 22),
  ('f1000000-0000-4000-8000-000000000001', 'Bail / Bond Procedures', 23),
  ('f1000000-0000-4000-8000-000000000001', 'Warrant', 24),
  ('f1000000-0000-4000-8000-000000000001', '8 Hours Clocked on Duty', 25),
  ('f1000000-0000-4000-8000-000000000001', '4 Days Since Academy', 26),
  ('f1000000-0000-4000-8000-000000000001', 'Radio Discipline / Communication', 27),
  ('f1000000-0000-4000-8000-000000000001', 'Miranda Rights Read Correctly', 28),
  ('f1000000-0000-4000-8000-000000000001', 'Personality / Professionalism Evaluation', 29),
  -- Final Ride Along · evaluation categories (10 pts each, 70% to pass)
  ('f1000000-0000-4000-8000-000000000001', 'Final Ride-Along · Radio Comms (10 pts)', 30),
  ('f1000000-0000-4000-8000-000000000001', 'Final Ride-Along · Decision Making (10 pts)', 31),
  ('f1000000-0000-4000-8000-000000000001', 'Final Ride-Along · Teamwork (10 pts)', 32),
  ('f1000000-0000-4000-8000-000000000001', 'Final Ride-Along · Leadership (10 pts)', 33);

commit;

-- Verify: should return 32
-- select count(*) from public.fto_checklist_template_items
-- where template_id = 'f1000000-0000-4000-8000-000000000001';
