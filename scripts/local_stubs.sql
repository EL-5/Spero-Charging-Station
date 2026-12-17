-- ════════════════════════════════════════════════════════════════════════════
-- local_stubs.sql — what Supabase provides and a plain PostgreSQL 16 cluster
-- does not. Apply this FIRST on a scratch database; never apply it to a real
-- Supabase project, and never move any of it into supabase/migrations/.
--
-- Stubbed, and nothing else:
--   • roles  anon, authenticated, service_role   (Supabase creates these; PostgREST
--     switches into them per request. service_role has BYPASSRLS, as it does there.)
--   • schema auth and auth.users                 (owned by GoTrue in Supabase;
--     drivers.auth_uid and staff.auth_uid reference it)
--   • auth.uid()                                 (reads the request JWT; here it
--     reads request.jwt.claim.sub so tests can "sign in" with SET LOCAL)
--   • auth.role(), auth.jwt()                    (same idea, for completeness)
--   • the auth.users rows for the fixed uuids seed.sql assigns to the six staff
--     and the eight drivers. On a real project those rows are created by sign-up
--     or invite, and seed.sql's auth_uid values are set afterwards.
--
-- Everything else in migrations/ and seed.sql is plain PostgreSQL.
-- ════════════════════════════════════════════════════════════════════════════

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

grant anon, authenticated, service_role to current_user;

create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

create table if not exists auth.users (
  id    uuid primary key,
  email text,
  phone text
);

-- Supabase's auth.uid() reads the verified JWT. Locally the "JWT" is a GUC, so a
-- test can become a person with:  set local request.jwt.claim.sub = '<uuid>';
create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create or replace function auth.role() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon')
$$;

create or replace function auth.jwt() returns jsonb
language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;

grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;

-- The identities seed.sql pins. Staff 9000…, drivers 9100….
insert into auth.users (id, phone) values
  ('90000000-0000-4000-8000-000000000001','+233245128842'),  -- Theophilus Adjei
  ('90000000-0000-4000-8000-000000000002','+233207714408'),  -- Kofi Asante
  ('90000000-0000-4000-8000-000000000003','+233559023318'),  -- Ama Serwaa
  ('90000000-0000-4000-8000-000000000004','+233243308807'),  -- Gifty Mensah
  ('90000000-0000-4000-8000-000000000005','+233302741100'),  -- Accra Mall estate
  ('90000000-0000-4000-8000-000000000006','+233240000001'),  -- Spero director
  ('91000000-0000-4000-8000-000000000001','+233245128842'),  -- driver d1
  ('91000000-0000-4000-8000-000000000002','+233208841170'),
  ('91000000-0000-4000-8000-000000000003','+233553107742'),
  ('91000000-0000-4000-8000-000000000004','+233274469025'),
  ('91000000-0000-4000-8000-000000000005','+233240083361'),
  ('91000000-0000-4000-8000-000000000006','+233265192284'),
  ('91000000-0000-4000-8000-000000000007','+233246639014'),
  ('91000000-0000-4000-8000-000000000008','+233532287760')
on conflict (id) do nothing;
