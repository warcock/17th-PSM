-- supabase_v2_fto_eval.sql
-- Adds a numeric score to FTO checklist items for the final ride-along
-- evaluation categories (/10 each). Apply AFTER supabase_v2_fto.sql.

alter table public.fto_checklist_items
  add column if not exists score smallint;

comment on column public.fto_checklist_items.score is
  'Ride-along evaluation score out of 10 (null for regular task items)';

-- links each checked-off item to the FTO report covering that ride-along session
alter table public.fto_checklist_items
  add column if not exists report_id uuid
  references public.fto_reports(id) on delete set null;

create index if not exists fto_checklist_items_report_idx
  on public.fto_checklist_items (report_id);

-- coverage flag: an item can only be completed on the checklist once the
-- session's FTO report has "put it in" (covered = true, linked via report_id)
alter table public.fto_checklist_items
  add column if not exists covered boolean not null default false;

create index if not exists fto_checklist_items_covered_idx
  on public.fto_checklist_items (covered) where covered;
