-- 14 · Spore AI Recruiter (AI screening calls through Sarvam Voice Agents)
-- Run once in Supabase → SQL Editor. Safe to run again. Changes no existing table.
-- What it adds:
--   air_calls  : one row per AI call attempt (admins only can see it; it holds phone numbers)
--   air_dnc    : permanent do-not-call list
--   air_submit : lets the voice server hand back a finished call. It only works with the
--                secret one-time token that Mycelium stored on that row, so nobody can
--                write fake results.

create table if not exists public.air_calls (
  ref          text primary key,
  token        text not null,
  candidate_id text,
  phone        text not null check (phone ~ '^[6-9][0-9]{9}$'),
  name         text,
  lang         text,
  source       text,
  status       text not null default 'queued',   -- queued · dialing · done · missed · failed · imported
  attempt_id   text,
  outcome      text,
  result       jsonb,
  attempts     int  not null default 0,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists air_calls_phone on public.air_calls (phone);
create index if not exists air_calls_status on public.air_calls (status);

create table if not exists public.air_dnc (
  phone  text primary key check (phone ~ '^[6-9][0-9]{9}$'),
  reason text,
  at     timestamptz not null default now()
);

alter table public.air_calls enable row level security;
alter table public.air_dnc   enable row level security;

drop policy if exists air_calls_admin on public.air_calls;
create policy air_calls_admin on public.air_calls for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists air_dnc_admin on public.air_dnc;
create policy air_dnc_admin on public.air_dnc for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.air_calls from anon;
revoke all on public.air_dnc   from anon;

-- the voice server calls this when Sarvam reports a finished attempt
create or replace function public.air_submit(p_ref text, p_token text, p_status text, p_result jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.air_calls; v jsonb; dnc boolean;
begin
  select * into r from public.air_calls where ref = p_ref for update;
  if not found or r.token is distinct from p_token or r.status not in ('queued','dialing') then
    return false;
  end if;
  v   := coalesce(p_result -> 'final_agent_variables', '{}'::jsonb);
  dnc := coalesce((v ->> 'do_not_call')::boolean, false)
         or coalesce(v ->> 'outcome', '') in ('do_not_call','wrong_number','not_interested');
  update public.air_calls
     set status     = case when p_status = 'connected' then 'done' else 'missed' end,
         outcome    = coalesce(nullif(v ->> 'outcome', ''), p_status),
         result     = left(p_result::text, 200000)::jsonb,
         updated_at = now()
   where ref = p_ref;
  if dnc then
    insert into public.air_dnc (phone, reason)
    values (r.phone, coalesce(nullif(v ->> 'outcome', ''), 'do_not_call'))
    on conflict (phone) do nothing;
  end if;
  return true;
end $$;

revoke all on function public.air_submit(text, text, text, jsonb) from public;
grant execute on function public.air_submit(text, text, text, jsonb) to anon, authenticated;
