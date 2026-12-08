-- =====================================================================
-- Mycelium · 13 · Team logins made by the owner
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run again. Changes no existing data except:
--   • profiles gets a "username" column (filled from the email)
-- What it adds:
--   • The OWNER = the first admin account ever created (Adithya).
--   • Only the owner can create logins (username + password, ready at once,
--     no email needed).
--   • Owner and admins can change a person's name, username, password and
--     role. Admins can manage everyone except admins; only the owner can
--     manage admins.
--   • Turning someone off, or changing their password, signs them out.
-- =====================================================================

alter table public.profiles add column if not exists username text;
-- allow every role the app offers
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin','manager','recruiter','coordinator','dataentry','viewer'));
update public.profiles
   set username = lower(split_part(email, '@', 1))
 where username is null and email like '%@team.sporemanpower.com';

-- the owner: the first admin profile ever created
create or replace function public.owner_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.profiles where role = 'admin' order by created_at asc, id asc limit 1
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and auth.uid() = public.owner_id()
     and exists (select 1 from public.profiles where id = auth.uid() and active)
$$;

-- may the signed-in person manage this profile?
create or replace function public.team_can_manage(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_owner()
      or (public.is_admin()
          and p_user <> public.owner_id()
          and coalesce((select role from public.profiles where id = p_user), '') <> 'admin')
$$;

-- login text → the email Supabase stores. "aarthi" → aarthi@team.sporemanpower.com
create or replace function public.team_login_email(p_login text) returns text
language plpgsql immutable as $$
declare l text := lower(trim(coalesce(p_login, '')));
begin
  if l ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then return l; end if;
  if l !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then
    raise exception 'Username must be 3–30 letters or numbers (dots, - and _ allowed), no spaces';
  end if;
  return l || '@team.sporemanpower.com';
end $$;

-- some Supabase versions need these text columns to be '' instead of empty
create or replace function public.team_fix_tokens(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare c text;
begin
  foreach c in array array['confirmation_token','recovery_token','email_change_token_new',
                           'email_change_token_current','email_change','phone_change',
                           'phone_change_token','reauthentication_token'] loop
    if exists (select 1 from information_schema.columns
                where table_schema = 'auth' and table_name = 'users' and column_name = c) then
      execute format('update auth.users set %I = coalesce(%I, '''') where id = $1', c, c) using p_user;
    end if;
  end loop;
end $$;

-- 1. create a login (owner only)
create or replace function public.team_create_user(p_login text, p_password text, p_name text, p_role text)
returns json language plpgsql security definer set search_path = public, auth, extensions as $$
declare em text; uid uuid := gen_random_uuid(); nm text := left(trim(coalesce(p_name, '')), 40);
        rl text := coalesce(nullif(trim(p_role), ''), 'recruiter');
begin
  if not public.is_owner() then raise exception 'Only the owner can create logins'; end if;
  if length(nm) < 2 then raise exception 'Type the person''s name'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'Password needs at least 8 characters'; end if;
  em := public.team_login_email(p_login);
  if exists (select 1 from auth.users where lower(email) = em) then raise exception 'That username is already taken'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
          extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb,
          jsonb_build_object('name', nm), now(), now());
  perform public.team_fix_tokens(uid);

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true),
          'email', now(), now(), now());

  -- the sign-up trigger already made a waiting profile; switch it on
  insert into public.profiles (id, email, name, role, active)
  values (uid, em, nm, rl, true)
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, active = true;
  update public.profiles
     set username = case when em like '%@team.sporemanpower.com' then split_part(em, '@', 1) else null end
   where id = uid;

  return json_build_object('id', uid, 'email', em);
end $$;

-- 2. set someone's password (owner: anyone · admin: non-admins). Signs them out.
create or replace function public.team_set_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if not public.team_can_manage(p_user) then raise exception 'You cannot change this person''s password'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'Password needs at least 8 characters'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
                        email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
   where id = p_user;
  if p_user <> auth.uid() then delete from auth.sessions where user_id = p_user; end if;
end $$;

-- 3. change someone's username / sign-in email
create or replace function public.team_set_login(p_user uuid, p_login text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare em text;
begin
  if not public.team_can_manage(p_user) then raise exception 'You cannot change this person''s login'; end if;
  em := public.team_login_email(p_login);
  if exists (select 1 from auth.users where lower(email) = em and id <> p_user) then raise exception 'That username is already taken'; end if;
  update auth.users set email = em, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = p_user;
  update auth.identities set identity_data = jsonb_set(coalesce(identity_data, '{}'::jsonb), '{email}', to_jsonb(em))
   where user_id = p_user and provider = 'email';
  update public.profiles
     set email = em,
         username = case when em like '%@team.sporemanpower.com' then split_part(em, '@', 1) else null end
   where id = p_user;
  return em;
end $$;

-- 4. sign someone out everywhere (used when they are switched off)
create or replace function public.team_sign_out(p_user uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.team_can_manage(p_user) then raise exception 'Not allowed'; end if;
  delete from auth.sessions where user_id = p_user;
end $$;

-- 5. admins who are not the owner may not change admins or make new admins
create or replace function public.guard_admin_rows() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_owner() then return new; end if;   -- SQL editor / owner
  if new.id = auth.uid() then
    if new.role <> old.role or new.active <> old.active then raise exception 'You cannot change your own role or access'; end if;
    return new;
  end if;
  if old.role = 'admin' or new.role = 'admin' then raise exception 'Only the owner can change admins'; end if;
  return new;
end $$;
drop trigger if exists profiles_guard_admin on public.profiles;
create trigger profiles_guard_admin before update on public.profiles
  for each row execute function public.guard_admin_rows();

revoke all on function public.team_create_user(text, text, text, text) from public, anon;
revoke all on function public.team_set_password(uuid, text) from public, anon;
revoke all on function public.team_set_login(uuid, text) from public, anon;
revoke all on function public.team_sign_out(uuid) from public, anon;
revoke all on function public.team_fix_tokens(uuid) from public, anon, authenticated;
grant execute on function public.team_create_user(text, text, text, text) to authenticated;
grant execute on function public.team_set_password(uuid, text) to authenticated;
grant execute on function public.team_set_login(uuid, text) to authenticated;
grant execute on function public.team_sign_out(uuid) to authenticated;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.owner_id() to authenticated;
grant execute on function public.team_can_manage(uuid) to authenticated;

notify pgrst, 'reload schema';
select 'Team logins ready. Owner: ' || coalesce((select name from public.profiles where id = public.owner_id()), '?') as result;
