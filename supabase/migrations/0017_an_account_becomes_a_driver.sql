-- ════════════════════════════════════════════════════════════════════════════
-- 0017 · AN ACCOUNT BECOMES A DRIVER
--
-- The SMS path works. A stranger can verify their number — and then meets
-- "invalid input syntax for type uuid" on the very next screen, because
-- nothing in this system ever created a `drivers` row. Supabase Auth makes an
-- auth.users row and stops there; the app's useDriver() finds nothing, and the
-- profile screen tries to UPDATE a row whose id is the empty string.
--
-- It could never have worked from the client either way: `drivers` has no
-- INSERT policy and, since 0014, no INSERT grant. That is correct and stays
-- that way — a phone must not be able to mint driver accounts, and
-- `ocpp_id_tag` in particular is the token the gateway authorises a charge by.
-- It is allocated here or nowhere.
--
-- THE NUMBER IS THE ACCOUNT. Where a drivers row already carries this msisdn,
-- the new auth user is linked to it rather than a second account appearing
-- beside it. That is the rule the sign-in screen states in as many words:
-- "your number is your SPERO account and your MoMo wallet". Whoever holds the
-- number holds the wallet, and they have just proved they hold it by reading a
-- code off it.
--
-- `create or replace trigger` rather than drop-then-create, so this migration
-- contains nothing destructive and can be applied without a human standing
-- over it.
-- ════════════════════════════════════════════════════════════════════════════

-- The tag series continues from whatever has already been handed out, rather
-- than restarting at one and colliding with the drivers who exist.
create sequence if not exists driver_tag_seq;
select setval(
  'driver_tag_seq',
  coalesce((select max(nullif(regexp_replace(ocpp_id_tag, '\D', '', 'g'), '')::int)
            from drivers), 0) + 1,
  false);

create or replace function handle_new_driver() returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_msisdn text;
  v_driver uuid;
begin
  -- Email accounts — the development door, and staff — are not drivers.
  if new.phone is null or length(new.phone) < 9 then
    return new;
  end if;

  -- auth.users stores the number without its plus; drivers.msisdn keeps E.164.
  v_msisdn := case when left(new.phone, 1) = '+' then new.phone else '+' || new.phone end;

  if exists (select 1 from drivers where auth_uid = new.id) then
    return new;
  end if;

  select id into v_driver from drivers where msisdn = v_msisdn;

  if v_driver is null then
    insert into drivers (auth_uid, msisdn, ocpp_id_tag)
    values (new.id, v_msisdn,
            'SPRD' || lpad(nextval('driver_tag_seq')::text, 4, '0'))
    returning id into v_driver;
  else
    update drivers set auth_uid = new.id where id = v_driver;
  end if;

  -- A driver without a wallet cannot be told what anything costs.
  if not exists (select 1 from wallets where driver_id = v_driver) then
    insert into wallets (driver_id) values (v_driver);
  end if;

  return new;
end $$;

comment on function handle_new_driver is
  'Turns a verified phone account into a driver with a wallet and an OCPP id tag. The tag is allocated here because it is what the gateway authorises a charge by, and a phone must never be able to choose its own.';

create or replace trigger t_auth_user_becomes_driver
  after insert on auth.users
  for each row execute function handle_new_driver();

-- ── anyone who signed up before this existed ───────────────────────────────
do $$
declare u record; v_driver uuid; v_msisdn text;
begin
  for u in
    select au.id, au.phone from auth.users au
    where au.phone is not null
      and not exists (select 1 from drivers d where d.auth_uid = au.id)
  loop
    v_msisdn := case when left(u.phone,1) = '+' then u.phone else '+' || u.phone end;
    select id into v_driver from drivers where msisdn = v_msisdn;
    if v_driver is null then
      insert into drivers (auth_uid, msisdn, ocpp_id_tag)
      values (u.id, v_msisdn, 'SPRD' || lpad(nextval('driver_tag_seq')::text, 4, '0'))
      returning id into v_driver;
    else
      update drivers set auth_uid = u.id where id = v_driver;
    end if;
    if not exists (select 1 from wallets where driver_id = v_driver) then
      insert into wallets (driver_id) values (v_driver);
    end if;
  end loop;
end $$;
