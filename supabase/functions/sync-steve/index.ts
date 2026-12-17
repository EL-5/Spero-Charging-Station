// ════════════════════════════════════════════════════════════════════════════
// SUPERSEDED — DO NOT DEPLOY. Kept only so the reasoning is on the record.
//
// This pulls: Supabase calls the gateway and asks what it knows. That can never
// run. The gateway sits on a forecourt network behind NAT with no inbound route
// from Supabase, in this setup and in production. A reconciliation pass that
// cannot run is not a safeguard — it is a note saying somebody should write one.
//
// Reconciliation now PUSHES, from the only component that can see both
// databases: steve/shim/app.py's Reconcile loop calls shim_session_upsert() and
// shim_heartbeat() (migration 0006) over the outbound path the mirror already
// uses. Drift is visible in v_gateway_health rather than in a log file.
//
// Delete this function from the project when convenient. It is left in the repo
// because "we wrote a pull pass and it was architecturally impossible" is worth
// remembering.
// ════════════════════════════════════════════════════════════════════════════

// ──────────────────────── the original note follows ─────────────────────────
// sync-steve — the reconciliation pass, not the live path.
//
// HOW DATA IS MEANT TO ARRIVE. The shim in front of SteVe forwards every OCPP
// message to us as it happens (steve/README.md, "The shim"), so connector_state
// and sessions are current within a second or two. This function is the backstop
// for the minutes when that did not happen — the shim restarted, the network
// dropped, SteVe was up and we were not. It runs on a schedule and asks one
// question: does the gateway know anything we do not?
//
// It fixes three disagreements:
//
//   1. Bay state       — the gateway's latest status, where ours is older
//   2. Missing charges — a charge the gateway has that we have no session for
//   3. Stale open      — a session we show running that the gateway has stopped
//
// WHAT IT WILL NOT DO. It never prices anything. A charge it closes is closed
// with the gateway's own stop reading, and 0001's close trigger computes the
// money from the tariff in force at start, exactly as for a charge that arrived
// normally. There is one code path for money in this system and it is in the
// database.
//
// NOR DOES IT KNOW WHAT STEVE IS. SteVe keeps its state in MariaDB with its own
// table names, which change between versions. Teaching this function that schema
// would weld the two together; instead the shim reads SteVe and answers
// /connector-status and /transactions in our vocabulary. Replacing SteVe is then
// a change to the shim and nothing else.
// ════════════════════════════════════════════════════════════════════════════

import { asService } from "../_shared/db.ts";
import {
  connectorStatusSince,
  gatewayConfigured,
  transactionsSince,
} from "../_shared/gateway.ts";
import { body, broke, json, preflight } from "../_shared/http.ts";

type Req = { since_minutes?: number };

type Report = {
  since: string;
  bay_state: number;
  charges_opened: number;
  charges_closed: number;
  disagreements: string[];
  note?: string;
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  if (!gatewayConfigured()) {
    return json({
      ok: false,
      reason: "The OCPP gateway has no address configured, so there is nothing to reconcile against.",
    }, 503);
  }

  try {
    const { since_minutes } = await body<Req>(req);
    // A generous window by default: a scheduled run every five minutes with a
    // sixty-minute look-back costs almost nothing and survives an hour's outage
    // without anyone intervening.
    const since = new Date(Date.now() - (since_minutes ?? 60) * 60_000)
      .toISOString();

    const svc = asService();
    const report: Report = {
      since, bay_state: 0, charges_opened: 0, charges_closed: 0,
      disagreements: [],
    };

    // ── 1 · bay state ──────────────────────────────────────────────────────
    for (const s of await connectorStatusSince(since)) {
      const { data: conn } = await svc
        .from("connectors")
        .select("id, bay_id, chargers!inner(ocpp_identity)")
        .eq("ocpp_connector_id", s.ocpp_connector_id)
        .eq("chargers.ocpp_identity", s.charge_point)
        .maybeSingle();

      if (!conn) {
        report.disagreements.push(
          `${s.charge_point} connector ${s.ocpp_connector_id} is on the gateway but not in the estate`,
        );
        continue;
      }

      // Only ever move our row forward in time. The live path is normally
      // ahead of this one, and overwriting it with an older status would make
      // a bay flicker back to a state it has already left.
      const { data: ours } = await svc
        .from("connector_state")
        .select("as_at")
        .eq("connector_id", conn.id)
        .maybeSingle();
      if (ours && new Date(ours.as_at) >= new Date(s.as_at)) continue;

      const { error } = await svc.from("connector_state").upsert({
        connector_id: conn.id,
        op_state: s.op_state,
        error_code: s.error_code === "NoError" ? null : s.error_code,
        as_at: s.as_at,
      }, { onConflict: "connector_id" });
      if (error) throw error;
      report.bay_state++;
    }

    // ── 2 and 3 · charges ──────────────────────────────────────────────────
    for (const t of await transactionsSince(since)) {
      const { data: have } = await svc
        .from("sessions")
        .select("id, reference, state")
        .eq("ocpp_transaction_id", t.ocpp_transaction_id)
        .maybeSingle();

      if (have) {
        const stopped = t.ended_at != null && t.meter_stop_wh != null;
        const stillOpenHere = !["closed", "aborted"].includes(have.state);
        if (stopped && stillOpenHere) {
          const { error } = await svc.from("sessions").update({
            state: "closed",
            ended_at: t.ended_at,
            meter_stop_wh: t.meter_stop_wh,
            stop_reason: t.stop_reason ?? "Reconciled",
            reconstructed: true,
          }).eq("id", have.id);
          if (error) throw error;
          // the close trigger has now priced it at the tariff it started on
          report.charges_closed++;
        }
        continue;
      }

      // A charge we never saw begin. Rebuild it from what the meter measured.
      const { data: conn } = await svc
        .from("connectors")
        .select("id, charger_id, site_id, bay_id, chargers!inner(ocpp_identity)")
        .eq("ocpp_connector_id", t.ocpp_connector_id)
        .eq("chargers.ocpp_identity", t.charge_point)
        .maybeSingle();
      if (!conn) {
        report.disagreements.push(
          `charge ${t.ocpp_transaction_id} is on ${t.charge_point} connector ${t.ocpp_connector_id}, which is not in the estate`,
        );
        continue;
      }

      const { data: drv } = await svc
        .from("drivers").select("id").eq("ocpp_id_tag", t.id_tag).maybeSingle();

      // the price that bay charged when the charge began — never today's price
      const { data: tar } = await svc
        .from("connector_tariffs")
        .select("tariff_id, during")
        .eq("connector_id", conn.id)
        .order("during", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!tar) {
        report.disagreements.push(
          `charge ${t.ocpp_transaction_id} began on ${conn.bay_id}, which has no published price`,
        );
        continue;
      }

      const { error } = await svc.from("sessions").insert({
        reference: `SPR-R${t.ocpp_transaction_id}`,
        connector_id: conn.id,
        charger_id: conn.charger_id,
        site_id: conn.site_id,
        driver_id: drv?.id ?? null,
        id_tag: t.id_tag,
        ocpp_transaction_id: t.ocpp_transaction_id,
        tariff_id: tar.tariff_id,
        started_at: t.started_at,
        meter_start_wh: t.meter_start_wh,
        ended_at: t.ended_at,
        meter_stop_wh: t.meter_stop_wh,
        stop_reason: t.stop_reason,
        state: t.ended_at ? "closed" : "charging",
        reconstructed: true,
      });

      if (error) {
        // An EXCLUDE violation here means that bay already has a session
        // covering that time: two sources disagreeing about one bay, which is a
        // thing for a person to read. It is reported, never forced.
        report.disagreements.push(
          `charge ${t.ocpp_transaction_id} on ${conn.bay_id}: ${error.message}`,
        );
        continue;
      }
      if (!drv) {
        report.disagreements.push(
          `charge ${t.ocpp_transaction_id} was authorised on tag ${t.id_tag}, which belongs to no driver — recorded with no driver, so nobody is billed for it`,
        );
      }
      report.charges_opened++;
    }

    if (report.disagreements.length) {
      report.note =
        "Disagreements are left alone for a person to read, never forced. Each one is a case where the gateway and the estate do not describe the same world.";
    }

    return json({ ok: true, ...report });
  } catch (e) {
    return broke(e, "sync-steve");
  }
});
