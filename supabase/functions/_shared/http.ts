// ════════════════════════════════════════════════════════════════════════════
// Shared HTTP shape for every SPERO Edge Function.
//
// One rule here: an error the driver caused gets the sentence the DATABASE
// wrote, verbatim. authorise_charge() already answers "Top up to at least
// GHS 29.50 to start a charge. The wallet holds GHS 5.20." — the app shows that
// as it stands. Rewriting it in TypeScript is how two copies of the same rule
// start to disagree.
// ════════════════════════════════════════════════════════════════════════════

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

/** A refusal the person can act on. `reason` is shown to them as written. */
export function refuse(reason: string, status = 400, extra: object = {}) {
  return json({ ok: false, reason, ...extra }, status);
}

/** Something broke on our side. The caller gets no internals. */
export function broke(e: unknown, where: string) {
  console.error(`[${where}]`, e instanceof Error ? e.stack ?? e.message : e);
  return json(
    { ok: false, reason: "Something went wrong at our end. Try again shortly." },
    500,
  );
}

export function preflight(req: Request): Response | null {
  return req.method === "OPTIONS" ? new Response("ok", { headers: CORS }) : null;
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
