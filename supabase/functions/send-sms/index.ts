// ════════════════════════════════════════════════════════════════════════════
// send-sms — the five digits, carried to a Ghanaian phone by Kairos Afrika.
//
// Supabase Auth has no built-in provider that reaches MTN, Vodafone and
// AirtelTigo well, so phone sign-in is wired through the Send SMS Hook: Auth
// generates and stores the code, calls this function with the number and the
// code, and this function is responsible only for delivery. Auth still owns
// everything that matters — the code, its lifetime, how many attempts a number
// gets, and the lockout. Nothing here can authenticate anyone.
//
// WHAT NEVER APPEARS IN A LOG. Not the code, not the API key, not the secret,
// and not the whole phone number. A log line that carries a live OTP is a log
// line that can sign someone in, and these logs are readable by anyone with
// project access.
//
// Configure (never commit these):
//   supabase secrets set KAIROS_API_KEY=...        from the Kairos portal
//   supabase secrets set KAIROS_API_SECRET=...     from the Kairos portal
//   supabase secrets set KAIROS_SENDER_ID=SperoCharge   approved on the portal
//   supabase secrets set SEND_SMS_HOOK_SECRET=v1,whsec_...   from Supabase
//
// See docs/SMS.md.
// ════════════════════════════════════════════════════════════════════════════

import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';

const KAIROS_URL = 'https://api.kairosafrika.com/v1/external/sms/quick';

/** How many digits Auth is configured to generate. The app draws exactly this
 *  many cells, so the two must agree — see docs/SMS.md. */
/* FIVE, because that is what the design system specifies and what the app
   draws. Supabase Auth's own default is SIX, so Auth has to be set to five as
   well — if the two disagree the driver types the code they were sent into a
   row of cells that is the wrong length and the Verify button never enables.
   This default was 6 and the app has always been 5, which would have failed on
   the very first real code. SPERO_OTP_DIGITS overrides it if that ever
   changes. */
const EXPECTED_DIGITS = Number(Deno.env.get('SPERO_OTP_DIGITS') ?? '5');

type HookPayload = {
  user?: { phone?: string };
  sms?: { otp?: string };
};

/** Kairos takes a bare international number — 233245128842 — where Supabase
 *  hands over +233245128842. Nothing else is reformatted: a number Auth
 *  accepted is a number Auth accepted. */
function forKairos(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

/** The last four digits and nothing else, for the one line this writes. */
function tail(phone: string): string {
  const d = phone.replace(/[^\d]/g, '');
  return d.length <= 4 ? '****' : `···${d.slice(-4)}`;
}

function fail(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: { http_code: status, message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail(405, 'POST only');

  const hookSecret = Deno.env.get('SEND_SMS_HOOK_SECRET');
  const apiKey = Deno.env.get('KAIROS_API_KEY');
  const apiSecret = Deno.env.get('KAIROS_API_SECRET');
  const sender = Deno.env.get('KAIROS_SENDER_ID');

  // A missing secret must never mean "skip the check". An unverified caller
  // can ask this function to send any text to any number at Spero's cost.
  if (!hookSecret) return fail(500, 'SEND_SMS_HOOK_SECRET is not set');
  if (!apiKey || !apiSecret || !sender) {
    return fail(500, 'Kairos credentials or sender id are not set');
  }

  const raw = await req.text();

  let payload: HookPayload;
  try {
    const wh = new Webhook(hookSecret.replace('v1,whsec_', ''));
    payload = wh.verify(raw, Object.fromEntries(req.headers)) as HookPayload;
  } catch {
    // Deliberately uninformative. Whoever sent this is not Supabase Auth.
    return fail(401, 'signature');
  }

  const phone = payload.user?.phone;
  const otp = payload.sms?.otp;
  if (!phone || !otp) return fail(400, 'no phone or no code in the hook payload');

  if (otp.length !== EXPECTED_DIGITS) {
    // Not fatal — the code is still delivered — but it means the app is
    // drawing the wrong number of cells, which a driver meets as a Verify
    // button that never enables.
    console.warn(
      `code is ${otp.length} digits, the app expects ${EXPECTED_DIGITS} — see docs/SMS.md`,
    );
  }

  // The message. It names SPERO so the code cannot be mistaken for another
  // service's, and it says the one thing that stops a driver being talked out
  // of their account over the phone.
  const message =
    `${otp} is your SPERO code. It expires shortly. ` +
    `SPERO will never ask you for this code or for your MoMo PIN.`;

  let res: Response;
  try {
    res = await fetch(KAIROS_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'x-api-secret': apiSecret,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ to: forKairos(phone), from: sender, message }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    console.error(`kairos unreachable for ${tail(phone)}: ${e instanceof Error ? e.message : e}`);
    return fail(502, 'the SMS provider could not be reached');
  }

  const body = await res.text();

  if (!res.ok) {
    // The provider's own words, trimmed, with no part of the code in them.
    console.error(`kairos refused ${tail(phone)}: ${res.status} ${body.slice(0, 200)}`);
    return fail(502, `the SMS provider refused the message (${res.status})`);
  }

  // Kairos answers 200 with a success flag of its own, and a 200 with
  // success:false is still a message that was not sent.
  try {
    const out = JSON.parse(body);
    if (out && out.success === false) {
      console.error(`kairos declined ${tail(phone)}: ${String(out.statusMessage).slice(0, 200)}`);
      return fail(502, 'the SMS provider declined the message');
    }
  } catch {
    // A 200 that is not JSON is still a 200. Kairos has delivered or it has
    // not, and there is nothing further to learn from the body.
  }

  console.log(`code sent to ${tail(phone)}`);
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
});
