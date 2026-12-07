-- =====================================================================
-- MYCELIUM — website job registrations
-- Paste into Supabase → SQL Editor → Run. Safe to run again.
-- Lets the public registration page send candidates straight into
-- Mycelium. Only the admin can see them, in the Registrations inbox.
-- =====================================================================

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

select 'Website registrations are connected ✔' as result;
