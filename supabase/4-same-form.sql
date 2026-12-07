-- Mycelium update: the website registration form now asks the same questions as the
-- Spore Recruiter form. This lets the registration save those extra answers.
-- Paste ALL of this into Supabase > SQL Editor and click Run (one time).

create or replace function public.submit_registration(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  allowed text[] := array['name','phone','whatsapp','gender','age','location','hometown','languages','role',
    'otherRoles','vertical','expYears','currentEmployer','currentSalary','expectedSalary','availability','joinDate',
    'qualification','education','skillsList','preferredAreas','shiftPref','jobType','documents','referWilling',
    'referrals','notes','consent','formLang','email','sr'];
  d jsonb := '{}'::jsonb;
  k text;
  ph text;
  nid text;
begin
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 60000 then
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
select 'Same form is connected ✔' as result;
