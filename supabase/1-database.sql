-- =====================================================================
-- MYCELIUM — Spore Manpower · database setup
-- Paste this whole file into Supabase → SQL Editor → Run.
-- Safe to run again: it never deletes data.
-- =====================================================================

-- ---------- 1. Team members ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  name       text not null default '',
  role       text not null default 'recruiter' check (role in ('admin','recruiter')),
  active     boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin')
$$;

-- The very first person to sign up becomes the admin (already approved).
-- Everyone after that is a recruiter who waits for the admin's approval.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare is_first boolean;
begin
  perform pg_advisory_xact_lock(7432101);
  select not exists (select 1 from public.profiles) into is_first;
  insert into public.profiles (id, email, name, role, active)
  values (
    new.id, new.email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(coalesce(new.email,'user'), '@', 1)),
    case when is_first then 'admin' else 'recruiter' end,
    is_first
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Never allow the last active admin to be removed or demoted.
create or replace function public.keep_one_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active) then
    if not exists (select 1 from public.profiles where role = 'admin' and active and id <> old.id) then
      raise exception 'There must be at least one active admin';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_keep_one_admin on public.profiles;
create trigger profiles_keep_one_admin before update on public.profiles
  for each row execute function public.keep_one_admin();

alter table public.profiles enable row level security;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_active());
drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.profiles from anon;
grant select, update on public.profiles to authenticated;

-- If someone signed up before this file was run, give them a profile now.
insert into public.profiles (id, email, name, role, active)
select u.id, u.email,
       coalesce(nullif(trim(u.raw_user_meta_data->>'name'), ''), split_part(coalesce(u.email,'user'), '@', 1)),
       case when row_number() over (order by u.created_at) = 1
                 and not exists (select 1 from public.profiles) then 'admin' else 'recruiter' end,
       row_number() over (order by u.created_at) = 1 and not exists (select 1 from public.profiles)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- ---------- 2. Deletion log (lets every device learn about deletions) ----------
create table if not exists public.deletions (
  id         bigint generated always as identity primary key,
  coll       text not null,
  rec_id     text not null,
  deleted_at timestamptz not null default clock_timestamp(),
  deleted_by uuid
);
alter table public.deletions enable row level security;
drop policy if exists deletions_read on public.deletions;
create policy deletions_read on public.deletions for select to authenticated using (public.is_active());
revoke all on public.deletions from anon;
grant select on public.deletions to authenticated;

create or replace function public.touch_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  return new;
end $$;

create or replace function public.log_deletion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.deletions (coll, rec_id, deleted_by) values (tg_table_name, old.id, auth.uid());
  return old;
end $$;

-- ---------- 3. Data tables ----------
-- Who can do what:
--   read            every approved team member
--   add / edit      every approved team member (settings & templates: admin only)
--   delete          admin only for candidates, jobs, clients, activity, settings, templates;
--                   any approved member for pipeline entries and tasks
do $$
declare
  t text;
  admin_write  text[] := array['settings','templates'];
  member_delete text[] := array['apps','tasks'];
begin
  foreach t in array array['candidates','jobs','clients','apps','tasks','activity','templates','settings'] loop
    execute format($f$
      create table if not exists public.%1$I (
        id         text primary key,
        data       jsonb not null default '{}'::jsonb,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        updated_by uuid
      )$f$, t);
    execute format('create index if not exists %I on public.%I (updated_at)', t || '_updated_at_idx', t);
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_active())', t || '_read', t);

    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    if t = any (admin_write) then
      execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t || '_insert', t);
      execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_update', t);
    elsif t = 'activity' then
      -- the activity log is append-only for recruiters: nobody but the admin can rewrite history
      execute format('create policy %I on public.%I for insert to authenticated with check (public.is_active())', t || '_insert', t);
      execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_update', t);
    else
      execute format('create policy %I on public.%I for insert to authenticated with check (public.is_active())', t || '_insert', t);
      execute format('create policy %I on public.%I for update to authenticated using (public.is_active()) with check (public.is_active())', t || '_update', t);
    end if;

    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    if t = any (member_delete) then
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_active())', t || '_delete', t);
    else
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || '_delete', t);
    end if;

    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch_row()', t);
    execute format('drop trigger if exists log_del on public.%I', t);
    execute format('create trigger log_del after delete on public.%I for each row execute function public.log_deletion()', t);

    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- One candidate per mobile number, enforced by the database itself.
alter table public.candidates
  add column if not exists phone10 text
  generated always as (right(regexp_replace(coalesce(data->>'phone',''), '\D', '', 'g'), 10)) stored;
create unique index if not exists candidates_phone_unique
  on public.candidates (phone10) where length(phone10) = 10;

-- ---------- 4. AI usage counter (daily limit per person) ----------
create table if not exists public.ai_usage (
  user_id uuid not null,
  day     date not null default current_date,
  count   int  not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
drop policy if exists ai_usage_admin_read on public.ai_usage;
create policy ai_usage_admin_read on public.ai_usage for select to authenticated using (public.is_admin());
revoke all on public.ai_usage from anon;
grant select on public.ai_usage to authenticated;

create or replace function public.ai_bump(daily_limit int default 300) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null or not public.is_active() then
    raise exception 'not_allowed';
  end if;
  insert into public.ai_usage (user_id, day, count) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
  returning count into n;
  if n > least(greatest(daily_limit, 1), 2000) then
    raise exception 'daily_limit';
  end if;
  return n;
end $$;
revoke all on function public.ai_bump(int) from public, anon;
grant execute on function public.ai_bump(int) to authenticated;
grant execute on function public.is_active() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ---------- 5. Live updates between devices ----------
do $$
declare t text;
begin
  foreach t in array array['candidates','jobs','clients','apps','tasks','activity','templates','settings','profiles','deletions'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; when undefined_object then null;
    end;
  end loop;
end $$;

-- ---------- 6. Website job registrations ----------

create table if not exists public.registrations (
  id         text primary key,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.registrations
  add column if not exists phone10 text
  generated always as (right(regexp_replace(coalesce(data->>'phone',''), '\D', '', 'g'), 10)) stored;
create index if not exists registrations_phone10_idx   on public.registrations (phone10, created_at);
create index if not exists registrations_updated_at_idx on public.registrations (updated_at);
create index if not exists registrations_created_at_idx on public.registrations (created_at);

alter table public.registrations enable row level security;
drop policy if exists registrations_read   on public.registrations;
drop policy if exists registrations_insert on public.registrations;
drop policy if exists registrations_update on public.registrations;
drop policy if exists registrations_delete on public.registrations;
create policy registrations_read   on public.registrations for select to authenticated using (public.is_admin());
create policy registrations_insert on public.registrations for insert to authenticated with check (public.is_admin());
create policy registrations_update on public.registrations for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy registrations_delete on public.registrations for delete to authenticated using (public.is_admin());

drop trigger if exists touch on public.registrations;
create trigger touch before insert or update on public.registrations for each row execute function public.touch_row();
drop trigger if exists log_del on public.registrations;
create trigger log_del after delete on public.registrations for each row execute function public.log_deletion();

revoke all on public.registrations from anon;
grant select, insert, update, delete on public.registrations to authenticated;

-- The only door the public page has: it can add one registration, nothing else.
-- It cannot read, change or delete anything.
create or replace function public.submit_registration(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  allowed text[] := array['name','phone','whatsapp','gender','age','location','hometown','languages','role',
    'otherRoles','vertical','expYears','currentEmployer','currentSalary','expectedSalary','availability','joinDate',
    'qualification','education','skillsList','preferredAreas','shiftPref','jobType','documents','referWilling',
    'referrals','notes','consent','formLang'];
  d jsonb := '{}'::jsonb;
  k text;
  ph text;
  nid text;
begin
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 20000 then
    raise exception 'invalid';
  end if;
  foreach k in array allowed loop
    if p ? k then d := d || jsonb_build_object(k, p->k); end if;
  end loop;
  if length(trim(coalesce(d->>'name',''))) < 2 or length(d->>'name') > 80 then
    raise exception 'invalid_name';
  end if;
  ph := right(regexp_replace(coalesce(d->>'phone',''), '\D', '', 'g'), 10);
  if ph !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid_phone';
  end if;
  if coalesce(d->'consent', 'false'::jsonb) <> 'true'::jsonb then
    raise exception 'no_consent';
  end if;
  if (select count(*) from public.registrations where phone10 = ph and created_at > now() - interval '1 day') >= 3 then
    raise exception 'too_many';
  end if;
  if (select count(*) from public.registrations where created_at > now() - interval '10 minutes') >= 300 then
    raise exception 'busy';
  end if;
  nid := 'r' || replace(gen_random_uuid()::text, '-', '');
  insert into public.registrations (id, data)
  values (nid, d || jsonb_build_object(
    'phone', ph,
    'status', 'new',
    'source', 'Website registration',
    'submittedAt', (extract(epoch from now()) * 1000)::bigint));
  return 'SPR-' || upper(right(nid, 6));
end $$;

revoke all on function public.submit_registration(jsonb) from public;
grant execute on function public.submit_registration(jsonb) to anon, authenticated;

do $$
begin
  execute 'alter publication supabase_realtime add table public.registrations';
exception when duplicate_object then null; when undefined_object then null;
end $$;


select 'Mycelium database is ready ✔' as result;
