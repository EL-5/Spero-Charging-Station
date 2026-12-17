// ════════════════════════════════════════════════════════════════════════════
// The OCPP gateway, behind one small contract.
//
// Nothing in this file knows what SteVe is. The Edge Functions ask for two
// things — start that bay, stop that charge — and the gateway answers Accepted
// or Rejected, which is OCPP 1.6's own vocabulary for a RemoteStartTransaction
// and RemoteStopTransaction response.
//
// WHY A CONTRACT AND NOT A STEVE CLIENT. SteVe on master (api-docs.json,
// info.version "3.15.0-SNAPSHOT") does expose a REST API — POST
// /api/v1/operations/RemoteStartTransaction and .../RemoteStopTransaction, with
// GET /api/v1/statistics/status and /api/v1/transactions to read back — so this
// could in principle call SteVe directly. Three reasons it does not:
//
//   1. That API authenticates with HTTP basic ("security": [{"basicAuth": []}]),
//      and the only account SteVe has is its admin. Putting the credential that
//      administers the whole OCPP server into an Edge Function, to press one
//      button, is a bad trade.
//   2. Its base path is unverified. The spec declares servers as "/" while the
//      web UI lives under /steve/manager, so whether the routes answer at
//      /api/v1/... or /steve/api/v1/... has to be checked against a running
//      instance, and the spec is a SNAPSHOT on master rather than the released
//      steve-3.15.0.
//   3. The live path is a push, not a poll: the shim forwards every OCPP
//      message to us as it arrives, which SteVe's REST API cannot do.
//
// So the shim is thin — mostly credential isolation, the push, and translating
// SteVe's names into ours — and phase 2 drops SteVe without this file changing.
// steve/README.md has the four routes and what each maps to.
//
// The gateway holds the WebSocket connections to the chargers. It is the only
// thing that does. An Edge Function never speaks OCPP.
// ════════════════════════════════════════════════════════════════════════════

const BASE = Deno.env.get("OCPP_GATEWAY_URL");
const TOKEN = Deno.env.get("OCPP_GATEWAY_TOKEN");

export type Verdict = {
  accepted: boolean;
  /** OCPP's own word, kept verbatim: Accepted | Rejected. */
  status: string;
  /** Plain English for the app when it is a refusal. */
  reason?: string;
};

function configured(): string | null {
  if (!BASE || !TOKEN) {
    return "Charging is not connected yet. The OCPP gateway has no address configured.";
  }
  return null;
}

async function call(path: string, payload: object): Promise<Verdict> {
  const missing = configured();
  if (missing) return { accepted: false, status: "Rejected", reason: missing };

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify(payload),
      // A charger that is awake answers in well under this. One that is not
      // awake must not hold the driver's screen for 30 seconds.
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === "TimeoutError";
    return {
      accepted: false,
      status: "Rejected",
      reason: timedOut
        ? "The charger did not answer. It may be offline — try another bay."
        : "Could not reach the charging network just now.",
    };
  }

  if (!res.ok) {
    return {
      accepted: false,
      status: "Rejected",
      reason: res.status === 404
        ? "That charger is not connected to the network."
        : "The charging network refused the request.",
    };
  }

  const out = await res.json().catch(() => ({}));
  const status = String(out.status ?? "Rejected");
  return {
    accepted: status === "Accepted",
    status,
    reason: status === "Accepted" ? undefined : (out.reason ??
      "The charger refused to start. Unplug, plug in again, and retry."),
  };
}

/** OCPP RemoteStartTransaction. The charger then opens the session itself with
 *  StartTransaction — we never write the session row from here. */
export function remoteStart(
  chargePoint: string,
  connectorId: number,
  idTag: string,
): Promise<Verdict> {
  return call("/remote-start", {
    chargePointId: chargePoint,
    connectorId,
    idTag,
  });
}

/** OCPP RemoteStopTransaction, by the charger's own transaction id. */
export function remoteStop(
  chargePoint: string,
  transactionId: number,
): Promise<Verdict> {
  return call("/remote-stop", { chargePointId: chargePoint, transactionId });
}

export function gatewayConfigured(): boolean {
  return configured() === null;
}

// ── reading back, for reconciliation ───────────────────────────────────────
// SteVe stores its state in MariaDB, and an Edge Function has no business
// holding a MariaDB driver or SteVe's table names. The shim sits next to SteVe,
// reads its tables, and answers these two routes in OUR vocabulary. When SteVe
// is replaced, the shim goes with it and sync-steve does not change.

export type GatewayStatus = {
  charge_point: string;
  ocpp_connector_id: number;
  op_state: string;      // OCPP ChargePointStatus, verbatim
  error_code: string | null;
  as_at: string;         // ISO 8601
};

export type GatewayTransaction = {
  ocpp_transaction_id: number;
  charge_point: string;
  ocpp_connector_id: number;
  id_tag: string;
  started_at: string;
  meter_start_wh: number;
  ended_at: string | null;
  meter_stop_wh: number | null;
  stop_reason: string | null;
};

async function read<T>(path: string, since: string): Promise<T[]> {
  if (configured()) throw new Error("the OCPP gateway has no address configured");
  const res = await fetch(`${BASE}${path}?since=${encodeURIComponent(since)}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    throw new Error(`gateway ${path} answered ${res.status}`);
  }
  const out = await res.json();
  return (out.rows ?? []) as T[];
}

/** The latest status of every bay the gateway has heard from since `since`. */
export function connectorStatusSince(since: string): Promise<GatewayStatus[]> {
  return read<GatewayStatus>("/connector-status", since);
}

/** Every charge the gateway opened or closed since `since`. */
export function transactionsSince(since: string): Promise<GatewayTransaction[]> {
  return read<GatewayTransaction>("/transactions", since);
}
