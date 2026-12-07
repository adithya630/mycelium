-- Mycelium · 11-archive.sql
-- Moves every candidate and job added before 1 Dec 2026 (India time) into the Archive.
-- Nothing is deleted. A full backup copy of candidates, jobs and pipeline is made first.
-- Safe to run more than once (the backup is only made the first time).

-- 1) Backups (private: nobody can read them through the app)
do $$
declare t text;
begin
  foreach t in array array['candidates','jobs','apps'] loop
    if to_regclass('public.backup_2026_12_01_' || t) is null then
      execute format('create table public.%I as select * from public.%I', 'backup_2026_12_01_' || t, t);
      execute format('alter table public.%I enable row level security', 'backup_2026_12_01_' || t);
      execute format('revoke all on public.%I from anon, authenticated', 'backup_2026_12_01_' || t);
    end if;
  end loop;
end $$;

-- 2) Archive everything added before today (1 Dec 2026, 00:00 India time)
update public.candidates
   set data = data || jsonb_build_object('archived', true, 'archivedAt', (extract(epoch from now()) * 1000)::bigint),
       updated_at = now()
 where coalesce(data->>'archived', 'false') <> 'true'
   and case when data->>'createdAt' ~ '^[0-9]+(\.[0-9]+)?$'
            then (data->>'createdAt')::numeric
            else extract(epoch from created_at) * 1000 end < 1796063400000;

update public.jobs
   set data = data || jsonb_build_object('archived', true, 'live', false, 'archivedAt', (extract(epoch from now()) * 1000)::bigint),
       updated_at = now()
 where coalesce(data->>'archived', 'false') <> 'true'
   and coalesce(data->>'live', 'false') <> 'true'
   and case when data->>'createdAt' ~ '^[0-9]+(\.[0-9]+)?$'
            then (data->>'createdAt')::numeric
            else extract(epoch from created_at) * 1000 end < 1796063400000;

-- 3) Result
select 'Archive is ready ✔  Candidates archived: ' ||
       (select count(*) from public.candidates where data->>'archived' = 'true') ||
       ' · still visible: ' || (select count(*) from public.candidates where coalesce(data->>'archived','false') <> 'true') ||
       ' · Jobs archived: ' || (select count(*) from public.jobs where data->>'archived' = 'true') ||
       ' · Backup rows: ' || (select count(*) from public.backup_2026_12_01_candidates) as result;
