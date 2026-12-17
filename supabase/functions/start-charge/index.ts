// ════════════════════════════════════════════════════════════════════════════
// start-charge — the driver taps Start on a bay.
//
// WHAT THIS DOES NOT DO: it does not create the session row. The charger does
// that, by sending StartTransaction once the contactor actually closes. If this
// function wrote the row optimistically, every refused start would leave a
// phantom charge on a bay, and sessions' EXCLUDE constraint would then refuse
// the real one. So the order is: authorise, ask the charger, and let the
// charger tell us a charge began.
//
// Sequence
//   1. Who is asking                     — their own JWT, their own driver row
//   2. May they charge at all            — authorise_charge() in the database,
//                                          which owns the rule and the wording
//   3. Is the bay actually free          — v_bays_public, the derived state
//   4. Ask the charger                   — RemoteStartTransaction via the shim
//   5. Tell the app what to wait for     — it then watches connector_state
// ════════════════════════════════════════════════════════════════════════════

import { asService, callerDriver } from "../_shared/db.ts";
import { remoteStart } from "../_shared/gateway.ts";
import { body, broke, json, preflight, refuse } from "../_shared/http.ts";

type Req = { bay_id?: string };

/** connectors joined to its charge point. There are no generated Database
 *  types in this repo yet, so the shape of the embedded relation is declared
 *  rather than inferred — and declared, not cast to any. */
type BayUnit = {
  ocpp_connector_id: number;
  chargers: { ocpp_identity: string; state: string } | null;
};

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    const { bay_id } = await body<Req>(req);
    if (!bay_id) return refuse("Which bay? Scan the QR code on the charger.", 400);

    // 1 ─ who is asking
    const driver = await callerDriver(req);
    if (!driver) return refuse("Sign in to start a charge.", 401);
    if (driver.state === "blocked") {
      return refuse("This account cannot start a charge. Contact support.", 403);
    }

    const svc = asService();

    // 2 ─ may they charge, and at what minimum balance. The database answers,
    //     including the sentence the driver reads.
    const { data: verdict, error: vErr } = await svc.rpc("authorise_charge", {
      p_id_tag: driver.ocpp_id_tag,
      p_bay_id: bay_id,
    });
    if (vErr) throw vErr;
    if (verdict?.status !== "Accepted") {
      // 402 for a money reason, 403 for an account reason — the app routes the
      // driver to Top up or to support on the strength of this.
      const money = verdict?.needed != null;
      return refuse(verdict?.reason ?? "This account cannot charge right now.",
        money ? 402 : 403, {
          status: verdict?.status,
          balance: verdict?.balance,
          needed: verdict?.needed,
        });
    }

    // 3 ─ is the bay free. public_state is derived from open sessions and the
    //     charger's own last word; there is no stored flag to be stale.
    const { data: bay, error: bErr } = await svc
      .from("v_bays_public")
      .select("bay_id, site_name, rated_kw, public_state")
      .eq("bay_id", bay_id)
      .maybeSingle();
    if (bErr) throw bErr;
    if (!bay) return refuse("That bay is not in service.", 404);

    if (bay.public_state !== "free") {
      const why: Record<string, string> = {
        in_use: "Someone is charging at that bay.",
        faulted: "That bay has a fault and is out of service.",
        offline: "That charger is not answering. Try another bay.",
        closed: "That bay is closed.",
        unpublished: "That bay is not open to drivers yet.",
        retired: "That bay is no longer in service.",
      };
      return refuse(why[bay.public_state] ?? "That bay is not available.", 409, {
        public_state: bay.public_state,
      });
    }

    // the charge point and gun behind the bay the driver scanned
    const { data: conn, error: cErr } = await svc
      .from("connectors")
      .select("ocpp_connector_id, chargers!inner(ocpp_identity, state)")
      .eq("bay_id", bay_id)
      .maybeSingle<BayUnit>();
    if (cErr) throw cErr;
    const charger = conn?.chargers;
    if (!conn || !charger) return refuse("That bay is not in service.", 404);
    if (charger.state !== "live") {
      return refuse("That charger is not in service yet.", 409);
    }

    // 4 ─ ask the charger
    const v = await remoteStart(
      charger.ocpp_identity,
      conn.ocpp_connector_id,
      driver.ocpp_id_tag,
    );
    if (!v.accepted) return refuse(v.reason!, 502, { status: v.status });

    // 5 ─ what the app should wait for. The session appears when the charger
    //     sends StartTransaction, normally within a few seconds.
    return json({
      ok: true,
      status: "Accepted",
      bay_id: bay.bay_id,
      site: bay.site_name,
      rated_kw: bay.rated_kw,
      stop_at_pct: driver.charge_limit_pct,
      watch: {
        // the app subscribes to this row and waits for Charging
        table: "connector_state",
        bay_id: bay.bay_id,
        expect: "Charging",
        timeout_s: 60,
      },
      message: "Plug in if you have not. The charge starts in a few seconds.",
    });
  } catch (e) {
    return broke(e, "start-charge");
  }
});
