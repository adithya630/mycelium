-- Mycelium · 12-recruiter-view.sql  (run once in Supabase → SQL Editor → paste → Run; safe to run again)
-- 1) Backups of everything this touches (made only the first time).
-- 2) Recruiters may see client NAMES. Client phone numbers, emails, contact persons, addresses and all fees
--    are moved into the locked table — only admin / manager can read them. The database enforces this.
-- 3) Archive (hidden from lists, kept safe, admin can bring back):
--      candidates added before 1 Dec 2026 · jobs and requirements older than 7 days ·
--      old clients (except clients of current jobs/requirements) · client enquiries older than 7 days.
-- 4) Candidate document upload links (photo, Aadhaar front/back, resume) — files land on the candidate's profile.

-- 1) backups
do $$
declare t text;
begin
  foreach t in array array['candidates','jobs','clients','requirements','enquiries','apps'] loop
    if to_regclass('public.'||t) is not null and to_regclass('public.backup_2026_12_01b_'||t) is null then
      execute format('create table public.%I as select * from public.%I', 'backup_2026_12_01b_'||t, t);
      execute format('alter table public.%I enable row level security', 'backup_2026_12_01b_'||t);
      execute format('revoke all on public.%I from anon, authenticated', 'backup_2026_12_01b_'||t);
    end if;
  end loop;
end $$;

-- 2) permissions: new "client.contact" (phone numbers, emails, contact persons, addresses)
create or replace function public.role_perms(r text) returns text[]
language sql immutable as $$
  select case r
    when 'admin'       then array['*']
    when 'manager'     then array['cand.edit','cand.delete','cand.export','job.edit','job.delete','client.view','client.contact','client.edit','client.delete','req.edit','req.delete','pipe.edit','task.edit','fees.view','reg.manage','ai.use','enq.manage','calls.all','activity.all','tasks.all']
    when 'recruiter'   then array['cand.edit','job.edit','req.edit','pipe.edit','task.edit','ai.use','client.view']
    when 'coordinator' then array['cand.edit','client.view','client.contact','pipe.edit','task.edit','ai.use']
    when 'dataentry'   then array['cand.edit','task.edit']
    else array[]::text[]
  end
$$;

create or replace function public.vault_keys(coll text, kind text) returns text[]
language sql immutable as $$
  select case coll||':'||kind
    when 'jobs:money'           then array['feeModel','feePercent','flatFee','fee','dealSize','commercial','billRate','margin']
    when 'jobs:contact'         then array['internalNotes','contactName','contactPhone','contactEmail','siteAddress']
    when 'requirements:money'   then array['commercial','dealSize','fee','feeModel','feePercent','flatFee']
    when 'requirements:contact' then array['contactName','contactPhone','contactEmail','refClientId','refName','refPhone','refType','refNote','notes','customNote','channel']
    when 'apps:money'           then array['fee','feeOverride','invoice','invoiceNo','invoiceAt','paid','paidAt','paymentStatus','billed','billedAt']
    when 'clients:contact'      then array['contactName','contactPhone','contactEmail','contactDesignation','contacts','phone','altPhone','whatsapp','email','website','address','billingAddress','gst','gstin','notes','internalNotes','sites','referredByName','referredBy','leadSource','map']
    when 'clients:money'        then array['feeModel','feePercent','flatFee','fee','dealSize','rateCard','paymentTerms','guaranteeDays','replacementPolicy','agreementStatus','agreementSigned','agreementExpiry','commercial','creditLimit']
    else array[]::text[]
  end
$$;

create or replace function public.vault_split() returns trigger
language plpgsql security definer set search_path = public as $$
declare kind text; k text; perm text; part jsonb; vid text; iv jsonb; ivp jsonb;
begin
  foreach kind in array array['contact','money'] loop
    perm := case kind when 'money' then 'fees.view' else 'client.contact' end;
    part := '{}'::jsonb;
    foreach k in array public.vault_keys(tg_table_name, kind) loop
      if new.data ? k then part := part || jsonb_build_object(k, new.data->k); new.data := new.data - k; end if;
    end loop;
    if tg_table_name = 'apps' and kind = 'contact' and jsonb_typeof(new.data->'interview') = 'object' then
      iv := new.data->'interview'; ivp := '{}'::jsonb;
      foreach k in array array['venue','contact','map','contactPhone'] loop
        if iv ? k then ivp := ivp || jsonb_build_object(k, iv->k); iv := iv - k; end if;
      end loop;
      new.data := jsonb_set(new.data, '{interview}', iv);
      if ivp <> '{}'::jsonb then part := part || jsonb_build_object('interview', ivp); end if;
    end if;
    if part <> '{}'::jsonb and (auth.uid() is null or public.has_perm(perm)) then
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

drop policy if exists vault_read on public.vault;
create policy vault_read on public.vault for select to authenticated
  using (public.has_perm(case data->>'kind' when 'money' then 'fees.view' else 'client.contact' end));

drop trigger if exists vault_split on public.clients;
create trigger vault_split before insert or update on public.clients for each row execute function public.vault_split();
drop trigger if exists vault_drop on public.clients;
create trigger vault_drop after delete on public.clients for each row execute function public.vault_drop();

-- client files in the work drive stay with people who may see client contacts
do $$ begin
  if to_regclass('public.files') is not null then
    execute 'drop policy if exists files_read on public.files';
    execute 'create policy files_read on public.files for select to authenticated using (public.is_active() and (public.is_admin() or owner = auth.uid() or ((data->>''restricted'') is distinct from ''true'' and (((data->>''scope'') is distinct from ''client'' and (data->>''private'') is distinct from ''true'') or public.has_perm(''client.contact'')))))';
  end if;
end $$;

-- move existing client contact details and fees into the locked table
update public.clients set data = data where data ?| (public.vault_keys('clients','contact') || public.vault_keys('clients','money'));

-- 3) archive
create or replace function public.myc_ms(d jsonb, k text, fallback timestamptz) returns numeric
language sql immutable as $$
  select case when d->>k ~ '^[0-9]+(\.[0-9]+)?$' then (d->>k)::numeric else extract(epoch from fallback) * 1000 end
$$;

-- candidates added before 1 Dec 2026 (India time)
update public.candidates set data = data || jsonb_build_object('archived', true, 'archivedAt', (extract(epoch from now())*1000)::bigint), updated_at = now()
 where coalesce(data->>'archived','false') <> 'true' and coalesce(data->>'revivedAt','') = ''
   and public.myc_ms(data,'createdAt',created_at) < 1796063400000;

-- jobs: older than 7 days → archive; added in the last 7 days → visible
update public.jobs set data = data || jsonb_build_object('archived', true, 'live', false, 'archivedAt', (extract(epoch from now())*1000)::bigint), updated_at = now()
 where coalesce(data->>'archived','false') <> 'true' and coalesce(data->>'live','false') <> 'true'
   and greatest(public.myc_ms(data,'createdAt',created_at), extract(epoch from created_at)*1000) < (extract(epoch from now())*1000 - 7*86400000);
update public.jobs set data = data || jsonb_build_object('archived', false), updated_at = now()
 where data->>'archived' = 'true'
   and greatest(public.myc_ms(data,'createdAt',created_at), extract(epoch from created_at)*1000) >= (extract(epoch from now())*1000 - 7*86400000);

-- requirements: older than 7 days → archive (the recent uploads stay visible)
do $$ begin
  if to_regclass('public.requirements') is not null then
    update public.requirements set data = data || jsonb_build_object('archived', true, 'archivedAt', (extract(epoch from now())*1000)::bigint), updated_at = now()
     where coalesce(data->>'archived','false') <> 'true' and coalesce(data->>'current','false') <> 'true'
       and greatest(public.myc_ms(data,'createdAt',created_at), public.myc_ms(data,'receivedAt',created_at), extract(epoch from created_at)*1000) < (extract(epoch from now())*1000 - 7*86400000);
  end if;
end $$;

-- clients: archive everyone except clients of visible jobs / requirements
update public.clients c set data = c.data || jsonb_build_object('archived', true, 'archivedAt', (extract(epoch from now())*1000)::bigint), updated_at = now()
 where coalesce(c.data->>'archived','false') <> 'true'
   and not exists (select 1 from public.jobs j where j.data->>'clientId' = c.id and coalesce(j.data->>'archived','false') <> 'true')
   and (to_regclass('public.requirements') is null or not exists (
        select 1 from public.requirements r where coalesce(r.data->>'archived','false') <> 'true'
          and (r.data->>'clientId' = c.id or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(r.data->'lines')='array' then r.data->'lines' else '[]'::jsonb end) l where l->>'companyId' = c.id))));
-- clients that a visible job / requirement uses come back
update public.clients c set data = c.data || jsonb_build_object('archived', false), updated_at = now()
 where c.data->>'archived' = 'true'
   and (exists (select 1 from public.jobs j where j.data->>'clientId' = c.id and coalesce(j.data->>'archived','false') <> 'true')
        or (to_regclass('public.requirements') is not null and exists (
        select 1 from public.requirements r where coalesce(r.data->>'archived','false') <> 'true'
          and (r.data->>'clientId' = c.id or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(r.data->'lines')='array' then r.data->'lines' else '[]'::jsonb end) l where l->>'companyId' = c.id)))));

-- client enquiries older than 7 days
do $$ begin
  if to_regclass('public.enquiries') is not null then
    update public.enquiries set data = data || jsonb_build_object('archived', true, 'archivedAt', (extract(epoch from now())*1000)::bigint), updated_at = now()
     where coalesce(data->>'archived','false') <> 'true'
       and greatest(public.myc_ms(data,'submittedAt',created_at), extract(epoch from created_at)*1000) < (extract(epoch from now())*1000 - 7*86400000);
  end if;
end $$;

-- 4) candidate document upload links
create table if not exists public.upload_links (
  token text primary key,
  cand_id text not null,
  owner uuid not null default auth.uid(),
  owner_name text,
  cand_name text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used int not null default 0
);
alter table public.upload_links enable row level security;
drop policy if exists ul_insert on public.upload_links;
drop policy if exists ul_read on public.upload_links;
create policy ul_insert on public.upload_links for insert to authenticated with check (public.is_active() and owner = auth.uid() and length(token) >= 24);
create policy ul_read on public.upload_links for select to authenticated using (public.is_admin() or owner = auth.uid());
revoke all on public.upload_links from anon;

-- a recruiter makes a link for one candidate (the random part comes from the browser's secure generator)
create or replace function public.upl_new(t text, cid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb; nm text;
begin
  if not public.is_active() or not public.has_perm('cand.edit') then return jsonb_build_object('ok', false, 'why', 'denied'); end if;
  if t !~ '^[a-z0-9]{24,64}$' then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  select data into c from public.candidates where id = cid;
  if c is null then return jsonb_build_object('ok', false, 'why', 'candidate'); end if;
  select name into nm from public.profiles where id = auth.uid();
  insert into public.upload_links(token, cand_id, owner, owner_name, cand_name) values (t, cid, auth.uid(), nm, c->>'name');
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.upl_new(text, text) to authenticated;

create or replace function public.upl_ok(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.upload_links where token = t and expires_at > now() and used < 15)
$$;
grant execute on function public.upl_ok(text) to anon, authenticated;

-- what the candidate's page may know: only the first name and what is already uploaded
create or replace function public.upl_check(t text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l record; c jsonb;
begin
  select * into l from public.upload_links where token = t;
  if not found then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if l.expires_at <= now() then return jsonb_build_object('ok', false, 'why', 'expired'); end if;
  select data into c from public.candidates where id = l.cand_id;
  return jsonb_build_object('ok', true, 'name', split_part(coalesce(c->>'name', l.cand_name, ''), ' ', 1), 'used', l.used,
    'have', coalesce((select jsonb_agg(distinct f.data->>'kind') from public.files f where f.data->>'scope' = 'cand' and f.data->>'ref' = l.cand_id and f.data->>'via' = 'link'), '[]'::jsonb));
end $$;
grant execute on function public.upl_check(text) to anon, authenticated;

create or replace function public.upl_done(t text, p text, kind text, mime text, sz bigint, fname text) returns jsonb
language plpgsql security definer set search_path = public, storage as $$
declare l record; fid text; restricted boolean; doc text; cur jsonb; c jsonb;
begin
  select * into l from public.upload_links where token = t and expires_at > now() and used < 15;
  if not found then return jsonb_build_object('ok', false, 'why', 'expired'); end if;
  if p not like 'upl/' || t || '/%' then return jsonb_build_object('ok', false, 'why', 'path'); end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'drive' and o.name = p) then return jsonb_build_object('ok', false, 'why', 'missing'); end if;
  if exists (select 1 from public.files f where f.data->>'path' = p) then return jsonb_build_object('ok', true); end if;
  if kind not in ('Photo','Aadhaar','Resume','PAN','Education certificate','Experience letter','Other') then kind := 'Other'; end if;
  restricted := kind in ('Aadhaar','PAN');
  fid := 'fl' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
  insert into public.files(id, owner, data) values (fid, case when restricted then null else l.owner end, jsonb_build_object(
    'name', left(regexp_replace(coalesce(fname,'file'), '[\x00-\x1f\\/]', ' ', 'g'), 140), 'path', p, 'size', sz, 'type', coalesce(mime,''),
    'kind', kind, 'scope', 'cand', 'ref', l.cand_id, 'restricted', restricted, 'by', 'Candidate (upload link)', 'byUid', case when restricted then null else l.owner::text end,
    'via', 'link', 'at', (extract(epoch from now())*1000)::bigint));
  update public.upload_links set used = used + 1 where token = t;
  doc := case kind when 'Photo' then 'Photos' when 'Aadhaar' then 'Aadhaar' when 'PAN' then 'PAN' when 'Education certificate' then 'Education certificates' when 'Experience letter' then 'Experience letter' else null end;
  select data into c from public.candidates where id = l.cand_id;
  if c is not null then
    cur := case when jsonb_typeof(c->'documents') = 'array' then c->'documents' else '[]'::jsonb end;
    if doc is not null and not (cur ? doc) then cur := cur || to_jsonb(doc); end if;
    update public.candidates set data = data || jsonb_build_object('documents', cur, 'docsAt', (extract(epoch from now())*1000)::bigint,
      'archived', false), updated_at = now() where id = l.cand_id;
    insert into public.activity(id, data) values ('a' || substr(md5(random()::text || clock_timestamp()::text), 1, 12), jsonb_build_object(
      'text', '📎 ' || coalesce(c->>'name','Candidate') || ' uploaded ' || lower(kind) || ' through the upload link', 'at', (extract(epoch from now())*1000)::bigint,
      'by', coalesce(l.owner_name, 'Candidate'), 'candidateId', l.cand_id, 'kind', 'doc'));
  end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.upl_done(text, text, text, text, bigint, text) to anon, authenticated;

-- the candidate's phone may upload only into its own link folder, while the link is valid
do $$ begin
  execute 'drop policy if exists myc_upl_add on storage.objects';
  execute $q$create policy myc_upl_add on storage.objects for insert to anon, authenticated
    with check (bucket_id = 'drive' and (storage.foldername(name))[1] = 'upl' and public.upl_ok((storage.foldername(name))[2]))$q$;
exception when others then raise notice 'Upload link storage rule was not created (%).', sqlerrm;
end $$;

select 'Recruiter view is ready ✔  Visible now — candidates: ' || (select count(*) from public.candidates where coalesce(data->>'archived','false') <> 'true')
  || ' · jobs: ' || (select count(*) from public.jobs where coalesce(data->>'archived','false') <> 'true')
  || ' · requirements: ' || (case when to_regclass('public.requirements') is null then '0' else (select count(*)::text from public.requirements where coalesce(data->>'archived','false') <> 'true') end)
  || ' · clients: ' || (select count(*) from public.clients where coalesce(data->>'archived','false') <> 'true')
  || '  |  In the archive — candidates: ' || (select count(*) from public.candidates where data->>'archived' = 'true')
  || ' · clients: ' || (select count(*) from public.clients where data->>'archived' = 'true') as result;
