// ════════════════════════════════════════════════════════════════════════════
// stop-charge — the driver taps Stop, or an operator stops a charge for them.
//
// As with starting, this does not close the session. It asks the charger to
// stop; the charger then sends StopTransaction with its final meter reading,
// and THAT is what closes the row and prices it. A charge closed from here with
// a figure of our own would be a guess at the last kilowatt-hour, and the money
// is computed from the meter or not at all.
//
// When a charger will not answer at all, the session is ended by hand instead —
// close_session_manually(), Operations only, billed at the last meter reading.
// This function points there rather than pretending.
// ════════════════════════════════════════════════════════════════════════════

import { asCaller, asService, callerDriver, callerStaff } from "../_shared/db.ts";
import { remoteStop } from "../_shared/gateway.ts";
import { body, broke, json, preflight, refuse } from "../_shared/http.ts";

type Req = { session_id?: string };

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;

  try {
    const { session_id } = await body<Req>(req);
    const svc = asService();

    const driver = await callerDriver(req);
    const staff = driver ? null : await callerStaff(req);
    if (!driver && !staff) return refuse("Sign in to stop a charge.", 401);

    // Which charge. A driver gets their own open one and may not name another;
    // the session_own_read policy is what enforces that, not this code — the
    // lookup runs under the caller's own rights for exactly that reason.
    const asMe = asCaller(req);
    let q = asMe
      .from("sessions")
      .select("id, reference, ocpp_transaction_id, state, driver_id, charger_id")
      .in("state", ["starting", "charging", "suspended", "finishing"]);

    if (session_id) q = q.eq("id", session_id);
    else if (driver) q = q.eq("driver_id", driver.id);
    else return refuse("Which charge? Name the session.", 400);

    const { data: rows, error: sErr } = await q
      .order("started_at", { ascending: false })
      .limit(1);
    if (sErr) throw sErr;

    const session = rows?.[0];
    if (!session) {
      return refuse(
        driver
          ? "You have no charge running."
          : "That charge is not running, or you cannot see it.",
        404,
      );
    }

    // An operator may stop a charge; §7 gives that to operations and above.
    if (staff && !["operations", "owner"].includes(staff.role)) {
      return refuse(
        `${staff.role} may not stop someone else's charge.`,
        403,
      );
    }

    if (session.ocpp_transaction_id == null) {
      // The charger never got as far as StartTransaction, so there is nothing
      // to stop remotely. This is the hand-ended case.
      return refuse(
        "That charge never started properly on the charger. Operations can end it by hand.",
        409,
        { needs_manual_close: true, reference: session.reference },
      );
    }

    const { data: charger, error: cErr } = await svc
      .from("chargers")
      .select("ocpp_identity")
      .eq("id", session.charger_id)
      .single();
    if (cErr) throw cErr;

    const v = await remoteStop(
      charger.ocpp_identity,
      Number(session.ocpp_transaction_id),
    );
    if (!v.accepted) {
      return refuse(
        v.reason! +
          " If it stays stuck, Operations can end the charge by hand at the last meter reading.",
        502,
        { status: v.status, needs_manual_close: true, reference: session.reference },
      );
    }

    return json({
      ok: true,
      status: "Accepted",
      reference: session.reference,
      watch: {
        // the receipt appears when StopTransaction lands and the close trigger
        // writes session_charges
        table: "session_charges",
        session_id: session.id,
        timeout_s: 60,
      },
      message: "Stopping. Your receipt appears in a few seconds.",
    });
  } catch (e) {
    return broke(e, "stop-charge");
  }
});
