-- Mycelium · piece 10 · Protect client details and money from recruiters
-- Run ONCE in Supabase → SQL Editor → New query → paste → Run, AFTER the new Mycelium (update 28) is deployed.
-- Safe to run again. Before changing anything it copies every affected table into backup_2026_12_* tables.
--
-- What changes:
--  • Client contact details, referral details, interview address and every money field (fee model, %, flat fee,
--    placement fee, invoice, commercial terms) are moved out of jobs / requirements / placements into a locked table.
--    Only people with "client.view" (client details) or "fees.view" (money) can read them. The database enforces this.
--  • Clients and client enquiries can only be read by people allowed to see clients / enquiries.
--  • Each person sees only their own calls, recordings, tasks and activity — unless allowed to see everyone's.
--  • Files on client profiles, and files in private team folders, are hidden from people without access.
--  • Admin sees everything exactly as before.

-- 0) backups (kept until you delete them)
do $$
declare t text;
begin
  foreach t in array array['clients','jobs','requirements','apps','enquiries','callevents','files','profiles'] loop
    if to_regclass('public.'||t) is not null and to_regclass('public.backup_2026_12_'||t) is null then
      execute format('create table public.%I as select * from public.%I', 'backup_2026_12_'||t, t);
      execute format('alter table public.%I enable row level security', 'backup_2026_12_'||t);   -- nobody can read a backup through the app
      execute format('revoke all on public.%I from anon, authenticated', 'backup_2026_12_'||t);
    end if;
  end loop;
end $$;

-- 1) new permissions (manager gets all of them; recruiter none; recruiter can no longer edit clients)
create or replace function public.role_perms(r text) returns text[]
language sql immutable as $$
  select case r
    when 'admin'       then array['*']
    when 'manager'     then array['cand.edit','cand.delete','cand.export','job.edit','job.delete','client.view','client.edit','client.delete','req.edit','req.delete','pipe.edit','task.edit','fees.view','reg.manage','ai.use','enq.manage','calls.all','activity.all','tasks.all']
    when 'recruiter'   then array['cand.edit','job.edit','req.edit','pipe.edit','task.edit','ai.use']
    when 'coordinator' then array['cand.edit','client.view','pipe.edit','task.edit','ai.use']
    when 'dataentry'   then array['cand.edit','task.edit']
    else array[]::text[]
  end
$$;
create or replace function public.my_name() returns text
language sql stable security definer set search_path = public as $$ select name from public.profiles where id = auth.uid() $$;
grant execute on function public.my_name() to authenticated;

-- 2) the locked table: one row per record and kind ('contact' or 'money')
create table if not exists public.vault (
  id text primary key,                 -- '<table>:<record id>:<kind>'
  data jsonb not null default '{}'::jsonb,   -- {coll, id, kind, v:{...the hidden fields...}}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.vault enable row level security;
drop policy if exists vault_read on public.vault;
create policy vault_read on public.vault for select to authenticated
  using (public.has_perm(case data->>'kind' when 'money' then 'fees.view' else 'client.view' end));
-- nobody writes it directly: only the automatic split below does
revoke all on public.vault from anon; grant select on public.vault to authenticated;
drop trigger if exists touch on public.vault;
create trigger touch before insert or update on public.vault for each row execute function public.touch_row();
create index if not exists vault_updated_idx on public.vault (updated_at);
do $$ begin execute 'alter publication supabase_realtime add table public.vault'; exception when duplicate_object then null; when undefined_object then null; end $$;

-- which fields are hidden, per table
create or replace function public.vault_keys(coll text, kind text) returns text[]
language sql immutable as $$
  select case coll||':'||kind
    when 'jobs:money'          then array['feeModel','feePercent','flatFee','fee','dealSize','commercial','billRate','margin']
    when 'jobs:contact'        then array['internalNotes','contactName','contactPhone','contactEmail','siteAddress']
    when 'requirements:money'  then array['commercial','dealSize','fee','feeModel','feePercent','flatFee']
    when 'requirements:contact' then array['contactName','contactPhone','contactEmail','refClientId','refName','refPhone','refType','refNote','notes','customNote','channel']
    when 'apps:money'          then array['fee','feeOverride','invoice','invoiceNo','invoiceAt','paid','paidAt','paymentStatus','billed','billedAt']
    else array[]::text[]
  end
$$;

-- on every save: hidden fields go to the vault (if the person may set them) and never stay in the open record
create or replace function public.vault_split() returns trigger
language plpgsql security definer set search_path = public as $$
declare kind text; k text; perm text; part jsonb; vid text; iv jsonb; ivp jsonb;
begin
  foreach kind in array array['contact','money'] loop
    perm := case kind when 'money' then 'fees.view' else 'client.view' end;
    part := '{}'::jsonb;
    foreach k in array public.vault_keys(tg_table_name, kind) loop
      if new.data ? k then part := part || jsonb_build_object(k, new.data->k); new.data := new.data - k; end if;
    end loop;
    -- the interview address / contact person / map link on a placement are client details
    if tg_table_name = 'apps' and kind = 'contact' and jsonb_typeof(new.data->'interview') = 'object' then
      iv := new.data->'interview'; ivp := '{}'::jsonb;
      foreach k in array array['venue','contact','map','contactPhone'] loop
        if iv ? k then ivp := ivp || jsonb_build_object(k, iv->k); iv := iv - k; end if;
      end loop;
      new.data := jsonb_set(new.data, '{interview}', iv);
      if ivp <> '{}'::jsonb then part := part || jsonb_build_object('interview', ivp); end if;
    end if;
    if part <> '{}'::jsonb and (auth.uid() is null or public.has_perm(perm)) then   -- people without access cannot write them either
      vid := tg_table_name||':'||new.id||':'||kind;
      insert into public.vault(id, data) values (vid, jsonb_build_object('coll', tg_table_name, 'id', new.id, 'kind', kind, 'v', part))
      on conflict (id) do update set data = jsonb_set(public.vault.data, '{v}',
        case when part ? 'interview' and (public.vault.data->'v') ? 'interview'
             then (public.vault.data->'v') || part || jsonb_build_object('interview', (public.vault.data->'v'->'interview') || (part->'interview'))
             else (public.vault.data->'v') || part end);
    end if;
  end loop;
  return new;
end $$;
create or replace function public.vault_drop() returns trigger
language plpgsql security definer set search_path = public as $$
begin delete from public.vault where id in (tg_table_name||':'||old.id||':contact', tg_table_name||':'||old.id||':money'); return old; end $$;
do $$
declare t text;
begin
  foreach t in array array['jobs','requirements','apps'] loop
    if to_regclass('public.'||t) is null then continue; end if;
    execute format('drop trigger if exists vault_split on public.%I', t);
    execute format('create trigger vault_split before insert or update on public.%I for each row execute function public.vault_split()', t);
    execute format('drop trigger if exists vault_drop on public.%I', t);
    execute format('create trigger vault_drop after delete on public.%I for each row execute function public.vault_drop()', t);
  end loop;
end $$;

-- 3) who may read what
drop policy if exists clients_read on public.clients;
create policy clients_read on public.clients for select to authenticated using (public.has_perm('client.view'));
do $$ begin
  if to_regclass('public.enquiries') is not null then
    execute 'drop policy if exists enquiries_read on public.enquiries';
    execute 'create policy enquiries_read on public.enquiries for select to authenticated using (public.has_perm(''enq.manage''))';
    execute 'drop policy if exists enquiries_update on public.enquiries';
    execute 'create policy enquiries_update on public.enquiries for update to authenticated using (public.has_perm(''enq.manage'')) with check (public.has_perm(''enq.manage''))';
  end if;
end $$;

-- calls: your own, unless allowed to see everyone's
do $$ begin
  if to_regclass('public.callevents') is not null then
    execute 'alter table public.callevents add column if not exists owner_id uuid default auth.uid()';
    execute 'update public.callevents c set owner_id = p.id from public.profiles p where c.owner_id is null and coalesce(c.data->>''owner'','''') <> '''' and p.name = c.data->>''owner''';
    execute 'drop policy if exists callevents_read on public.callevents';
    execute 'create policy callevents_read on public.callevents for select to authenticated using (public.has_perm(''calls.all'') or owner_id = auth.uid())';
    execute 'drop policy if exists callevents_update on public.callevents';
    execute 'create policy callevents_update on public.callevents for update to authenticated using (public.has_perm(''calls.all'') or owner_id = auth.uid()) with check (public.has_perm(''calls.all'') or owner_id = auth.uid())';
  end if;
end $$;

-- tasks and activity: your own, unless allowed to see everyone's
drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks for select to authenticated
  using (public.is_active() and (public.has_perm('tasks.all') or updated_by = auth.uid() or data->>'owner' = public.my_name()));
drop policy if exists activity_read on public.activity;
create policy activity_read on public.activity for select to authenticated
  using (public.is_active() and (public.has_perm('activity.all') or updated_by = auth.uid() or data->>'by' = public.my_name()));

-- files: client documents and private folders only for people who may see clients
do $$ begin
  if to_regclass('public.files') is not null then
    execute 'drop policy if exists files_read on public.files';
    execute 'create policy files_read on public.files for select to authenticated using (public.is_active() and (public.is_admin() or owner = auth.uid() or ((data->>''restricted'') is distinct from ''true'' and (((data->>''scope'') is distinct from ''client'' and (data->>''private'') is distinct from ''true'') or public.has_perm(''client.view'')))))';
  end if;
end $$;

-- 4) move what is already stored: re-saving each row runs the split above (as the database owner, so nothing is lost)
update public.jobs set data = data where data ?| (public.vault_keys('jobs','money') || public.vault_keys('jobs','contact'));
do $$ begin if to_regclass('public.requirements') is not null then
  execute 'update public.requirements set data = data where data ?| (public.vault_keys(''requirements'',''money'') || public.vault_keys(''requirements'',''contact''))'; end if; end $$;
update public.apps set data = data where data ?| public.vault_keys('apps','money') or (jsonb_typeof(data->'interview') = 'object' and (data->'interview') ?| array['venue','contact','map','contactPhone']);

select 'Protection is on ✔  — hidden fields moved: ' || (select count(*) from public.vault) as result;
