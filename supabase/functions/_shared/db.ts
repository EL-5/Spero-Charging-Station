// ════════════════════════════════════════════════════════════════════════════
// The two database clients, and the one thing they are each for.
//
//   asCaller(req)  — carries the caller's own JWT, so every read is subject to
//                    the policies in 0002_rls.sql. Use it for anything that
//                    answers the question "what may THIS person see or do".
//   asService()    — service_role, which has BYPASSRLS. Use it only where the
//                    gateway speaks, or to call a SECURITY DEFINER function
//                    that does its own checking.
//
// Writing through asService() to save an argument is how row-level security
// quietly stops being the rule. Every place below says which one it uses and
// why.
// ════════════════════════════════════════════════════════════════════════════

import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2.49.4";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

export function asCaller(req: Request): SupabaseClient {
  return createClient(URL, ANON, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
}

export function asService(): SupabaseClient {
  return createClient(URL, SERVICE, { auth: { persistSession: false } });
}

/** The signed-in driver, or null. Resolved under the caller's own rights: the
 *  driver_self_read policy means this returns their row and nobody else's. */
export async function callerDriver(req: Request) {
  const db = asCaller(req);
  const { data: auth } = await db.auth.getUser();
  if (!auth?.user) return null;

  const { data, error } = await db
    .from("drivers")
    .select("id, ocpp_id_tag, first_name, state, charge_limit_pct")
    .eq("auth_uid", auth.user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** The signed-in staff member, or null. Same reasoning: staff_self_read. */
export async function callerStaff(req: Request) {
  const db = asCaller(req);
  const { data: auth } = await db.auth.getUser();
  if (!auth?.user) return null;

  const { data, error } = await db
    .from("staff")
    .select("id, name, role, all_sites, state")
    .eq("auth_uid", auth.user.id)
    .maybeSingle();
  if (error) throw error;
  return data?.state === "active" ? data : null;
}
