-- ════════════════════════════════════════════════════════════════════════════
-- 0014 · THE APP IS GIVEN EXACTLY WHAT IT WRITES, AND NOTHING ELSE
--
-- 0013 closed the functions anybody with the app's key could call. This closes
-- the tables. A readiness pass found that `authenticated` held INSERT, UPDATE
-- and DELETE on effectively every table in the schema — wallets,
-- wallet_movements, sessions, session_charges, tariffs, chargers, sites, staff,
-- roles, audit_log. Twenty-one tables, full write rights.
--
-- Row-level security held every one of them: none of those tables has a write
-- policy, and no policy means deny. So nothing was exploitable through them.
-- But that is the same "the depth holds" argument 0013 refused to accept, and
-- for the same reason: a table that is protected only by the absence of a
-- policy is one `create policy` away from catastrophe, and a grant that broad
-- tells anyone reading the schema exactly where to push.
--
-- ONE OF THEM WAS ACTUALLY EXPLOITABLE, because there the grant and a policy
-- met. `drivers` has driver_self_update — rightly, the app writes a name and a
-- charge limit — and the grant covered every column of the row. The policy
-- only asks that the row still be yours afterwards, so a signed-in driver
-- could change:
--
--   · ocpp_id_tag  — the token the gateway authorises a charge by. Set it to
--                    another driver's tag and the next charge is billed to
--                    their wallet. That is theft, by one UPDATE, from the app's
--                    own key.
--   · state        — a blocked driver unblocks themselves.
--   · blocked_reason, blocked_by — and erases why.
--
-- auth_uid was already safe: the policy's check is `auth_uid = auth.uid()`,
-- which a row pointed at someone else fails.
--
-- So: revoke every write everywhere, then grant back the four things the
-- driver app actually does, column by column where columns matter.
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1 · take it all back ───────────────────────────────────────────────────
do $$
declare r record;
begin
  for r in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format(
      'revoke insert, update, delete, truncate on public.%I from anon, authenticated',
      r.relname);
  end loop;
end $$;

-- ── 2 · give back exactly what the app writes ──────────────────────────────
-- Checked against every .update(), .insert(), .upsert() and .delete() in the
-- app: four of them, in four files.

-- screens/profile.tsx writes a name and an email; hooks/use-charge-limit.ts
-- writes the limit; the garage's account screen asks for deletion. msisdn is
-- deliberately NOT here — a phone number is the sign-in identity and changing
-- it has to go through verification, not a PATCH.
grant update (
  first_name, last_name, email,
  momo_msisdn, default_psp, payment_label,
  charge_limit_pct, deletion_requested_at
) on drivers to authenticated;

-- hooks/use-vehicles.ts adds, edits and removes the driver's own cars.
-- vehicle_own_insert / _update / _delete already scope every one of these to
-- `driver_id = auth_driver_id()`.
grant insert, update, delete on vehicles to authenticated;

-- hooks/use-notices.ts marks a notice read. Only that column.
grant update (read_at) on notifications to authenticated;

-- hooks/use-notices.ts stars and unstars a site. fav_own scopes both.
grant insert, delete on driver_favourites to authenticated;

-- `anon` is granted nothing at all. An unauthenticated caller reads the public
-- site list and the published tariff, and writes nothing, ever.

-- ── 3 · a note for whoever builds the console's wizard ─────────────────────
-- The staff console signs in as a person, so its writes also arrive as
-- `authenticated`. It therefore cannot write chargers, connectors, sites or
-- tariffs after this migration, which is correct: staff actions that change
-- the estate or move money go through SECURITY DEFINER functions that check
-- the role and the limit (credit_wallet, refund_session,
-- close_session_manually), and the add-a-charger wizard must get one of its
-- own rather than a table grant. A grant would hand every role the same power
-- and leave the capability matrix describing a fiction.

-- ── prove it afterwards ────────────────────────────────────────────────────
--   select table_name, privilege_type, string_agg(column_name, ', ')
--   from information_schema.column_privileges
--   where table_schema = 'public' and grantee = 'authenticated'
--     and privilege_type in ('INSERT','UPDATE','DELETE')
--   group by table_name, privilege_type order by table_name;
--
-- Expect: drivers UPDATE (8 columns), notifications UPDATE (read_at),
-- vehicles INSERT/UPDATE/DELETE, driver_favourites INSERT/DELETE. Nothing else,
-- and nothing at all for anon.
