/**
 * The two Edge Functions the driver app calls.
 *
 * Both answer in one shape: `{ ok: true, ... }` or `{ ok: false, reason, ... }`
 * where `reason` is the sentence the DATABASE or the GATEWAY produced. That
 * sentence is what the driver reads. Nothing here rewrites it, and nothing here
 * substitutes "something went wrong" — a driver standing at a charger at night
 * needs to know whether to top up, move bay, or call someone.
 */
import { supabase } from './supabase';

/**
 * Where the Edge Functions live.
 *
 * In production that is the project's own /functions/v1. In development it can
 * be a locally served copy, because the OCPP gateway runs on a laptop behind
 * NAT and a function running in Supabase's cloud cannot reach it — the same
 * asymmetry that made the old pull-based sync impossible and the shim push
 * instead. Setting EXPO_PUBLIC_FUNCTIONS_URL points the app at the local copy
 * so the whole chain can be exercised end to end.
 */
const LOCAL = process.env.EXPO_PUBLIC_FUNCTIONS_URL;

export type Refusal = { ok: false; reason: string; [k: string]: unknown };

export type StartOk = {
  ok: true;
  status: 'Accepted';
  bay_id: string;
  site: string | null;
  rated_kw: number | null;
  message: string;
  [k: string]: unknown;
};

export type StopOk = {
  ok: true;
  message: string;
  [k: string]: unknown;
};

async function callLocal<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T | Refusal> {
  const { data: s } = await supabase.auth.getSession();
  try {
    const res = await fetch(`${LOCAL}/${name}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(s.session ? { Authorization: `Bearer ${s.session.access_token}` } : null),
      },
      body: JSON.stringify(body),
    });
    return (await res.json()) as T | Refusal;
  } catch {
    return {
      ok: false,
      reason:
        'Could not reach SPERO. Check your connection — if a charge is running it ' +
        'is not affected.',
    };
  }
}

async function call<T>(name: string, body: Record<string, unknown>): Promise<T | Refusal> {
  if (LOCAL) return callLocal<T>(name, body);

  const { data, error } = await supabase.functions.invoke(name, { body });

  if (error) {
    // A non-2xx carries our own JSON body. Dig the reason out of it rather than
    // reporting the HTTP status, which means nothing to a driver.
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const parsed = (await ctx.json()) as Refusal;
        if (parsed && typeof parsed.reason === 'string') return parsed;
      } catch {
        // fall through to the transport message below
      }
    }
    return {
      ok: false,
      reason:
        'Could not reach SPERO. Check your connection — if a charge is running it ' +
        'is not affected.',
    };
  }

  return data as T;
}

export function startCharge(bay_id: string) {
  return call<StartOk>('start-charge', { bay_id });
}

export function stopCharge(session_id: string) {
  return call<StopOk>('stop-charge', { session_id });
}
