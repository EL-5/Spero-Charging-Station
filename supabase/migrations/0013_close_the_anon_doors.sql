-- ════════════════════════════════════════════════════════════════════════════
-- 0013 · THINGS THE PUBLIC KEY SHOULD NEVER HAVE BEEN ABLE TO CALL
--
-- NOT YET APPLIED. Run this against the project before launch.
--
-- The publishable key ships inside the driver app. Anyone who installs it has
-- it, so `anon` is not "nobody" — it is "anybody with a phone". A readiness
-- pass found eight SECURITY DEFINER functions reachable with that key.
--
-- ONE OF THEM IS ACTUALLY EXPLOITABLE. shim_bay_state() has no guard of its
-- own — it does not need one, because only the gateway was ever meant to
-- reach it — so anyone with the app's key can tell the database that every
-- bay at Kotoka is Faulted, or that an occupied one is Free. No money moves,
-- but a driver drives across Accra to a bay that is not there.
--
-- THE REST ARE DEFENCE IN DEPTH, AND THE DEPTH HOLDS. credit_wallet(),
-- refund_session() and close_session_manually() all begin with
-- require_staff(), which raises for anyone who is not active staff, so an
-- anonymous caller gets an exception rather than a credit. They are still
-- closed here, because a money function that is merely difficult to abuse is
-- one careless edit away from being easy, and because being able to probe it
-- at all tells an attacker it exists.
--
-- WHY THIS HAPPENED, so it does not happen again: migration 0005 grants
-- EXECUTE broadly, and a per-function `revoke from public` does not undo a
-- grant made directly to `anon` and `authenticated`. Every function written
-- since 0006 names its grantee explicitly and none of those were exposed.
-- That is the pattern to keep.
-- ════════════════════════════════════════════════════════════════════════════

-- ── the gateway's own, and nobody else's ───────────────────────────────────
revoke execute on function shim_bay_state(text, int, text, text, timestamptz)
  from anon, authenticated;
revoke execute on function authorise_charge(text, text) from anon, authenticated;
revoke execute on function add_meter_partition(date) from anon, authenticated;

-- ── staff actions: the console calls these as a signed-in person, so
--    `authenticated` stays and the guard inside decides. `anon` has no
--    business here at all. ───────────────────────────────────────────────────
revoke execute on function credit_wallet(uuid, numeric, text) from anon;
revoke execute on function refund_session(uuid, numeric, text) from anon;
revoke execute on function close_session_manually(uuid, text) from anon;
revoke execute on function money_limit(staff_role, text) from anon;
revoke execute on function require_staff() from anon;

-- ── NOT revoked, deliberately ──────────────────────────────────────────────
-- auth_driver_id(), auth_role(), auth_sites() and auth_staff_id() stay
-- callable by `authenticated`. They are read-only, they return only the
-- caller's own identity, and row-level security policies call them in the
-- querying user's own context — revoking them would not harden anything and
-- would break every policy that protects a driver's data.

-- ── prove it afterwards ────────────────────────────────────────────────────
-- Every row of this should read false, false for the first eight names.
--
--   select p.proname,
--          has_function_privilege('anon', p.oid, 'EXECUTE')          as anon_can,
--          has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_can
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public'
--     and p.proname in ('shim_bay_state','authorise_charge','add_meter_partition',
--                       'credit_wallet','refund_session','close_session_manually',
--                       'money_limit','require_staff')
--   order by p.proname;
--
-- credit_wallet, refund_session, close_session_manually, money_limit and
-- require_staff should keep auth_can = true. The first three should be false
-- on both.
