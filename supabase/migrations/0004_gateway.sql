-- ════════════════════════════════════════════════════════════════════════════
-- SPERO Charge — 0004_gateway.sql — the one thing the gateway may write.
--
-- The shim mirrors every StatusNotification as it goes past, which is what
-- makes a bay's state current within a second or two instead of within a
-- polling interval. It writes through this function and nothing else.
--
-- Why a function rather than a table grant:
--
--   • The shim speaks SteVe's vocabulary — a charge box id and a connector
--     number. It has no business knowing that a bay is a row in connectors
--     with a uuid, or doing the join to find it.
--   • Status reports can arrive out of order, and a late one must never drag a
--     bay back to a state it has already left. The ordering rule lives here, in
--     one place, rather than in whatever is calling.
--   • A charge point SteVe knows but the estate does not is a real condition
--     during commissioning. It is reported, not inserted: nothing invents a bay.
-- ════════════════════════════════════════════════════════════════════════════

create function shim_bay_state(
  p_charge_point text,
  p_connector    int,
  p_state        text,
  p_error        text,
  p_as_at        timestamptz
) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  v_connector uuid;
  v_bay       text;
  v_have      timestamptz;
begin
  if p_state is null then
    raise exception 'a status report with no status';
  end if;

  select c.id, c.bay_id into v_connector, v_bay
  from connectors c
  join chargers ch on ch.id = c.charger_id
  where ch.ocpp_identity = p_charge_point
    and c.ocpp_connector_id = p_connector;

  if not found then
    -- Not an error. A unit being commissioned is in SteVe before it is a bay
    -- here, and the technician's wizard is what makes it one.
    return jsonb_build_object(
      'applied', false,
      'reason', format('%s connector %s is not a bay in the estate',
                       p_charge_point, p_connector));
  end if;

  select as_at into v_have from connector_state where connector_id = v_connector;
  if v_have is not null and v_have >= p_as_at then
    -- a reordered or replayed frame; the bay has already moved on
    return jsonb_build_object('applied', false, 'reason', 'stale',
                              'bay_id', v_bay, 'held', v_have);
  end if;

  insert into connector_state (connector_id, op_state, error_code, as_at, received_at)
  values (v_connector, p_state::connector_op_state,
          nullif(p_error, 'NoError'), p_as_at, now())
  on conflict (connector_id) do update
     set op_state    = excluded.op_state,
         error_code  = excluded.error_code,
         as_at       = excluded.as_at,
         received_at = excluded.received_at;

  return jsonb_build_object('applied', true, 'bay_id', v_bay, 'op_state', p_state);
end $$;
comment on function shim_bay_state is 'The gateway reports one bay''s OCPP status by charge point and connector number. Never moves a bay backwards in time, never invents one.';

revoke all on function shim_bay_state(text, int, text, text, timestamptz) from public;
grant execute on function shim_bay_state(text, int, text, text, timestamptz)
  to service_role;
