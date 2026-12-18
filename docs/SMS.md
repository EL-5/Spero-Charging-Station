# The five digits

A driver's phone number is their SPERO account, their wallet and their MoMo
identity. There is no password anywhere in this product, so the code that
confirms the number is the only thing standing between someone and an account
that can spend money. That is why this is wired the way it is.

## How it works

Supabase Auth owns everything that matters. It generates the code, stores it
hashed, decides how long it lives, counts the attempts and locks the number.
It then calls an Edge Function — the **Send SMS Hook** — with just the number
and the code, and that function's only job is delivery. Nothing in
`supabase/functions/send-sms` can authenticate anyone, and nothing in it
decides whether a code is right.

Delivery is **Kairos Afrika**, which reaches MTN, Vodafone and AirtelTigo
directly rather than routing a Ghanaian number through an international
aggregator.

```
driver taps Continue
  → app calls supabase.auth.signInWithOtp({ phone })
  → Auth makes the code, stores it, and POSTs the Send SMS Hook
  → send-sms verifies the hook signature
  → POST https://api.kairosafrika.com/v1/external/sms/quick
  → the phone buzzes
  → driver types it; Auth checks it; the app gets a session
```

## Setting it up

### 1 · A sender ID on the Kairos portal

Sign in at <https://kairosafrika.com> and have a sender ID approved —
`SPERO` is the one to ask for. A sender ID has to be approved before it can
be used, so do this first; it is the part with someone else's timeline on it.
While you are there, generate an API key and secret.

### 2 · Turn on phone sign-in

Supabase dashboard → **Authentication → Sign In / Providers → Phone**.
Enable it. You do **not** need to fill in Twilio or any other provider's
credentials — the hook replaces them.

Set the OTP length while you are on that screen, and note what you set. The
prototype specifies five digits and the app draws five cells; if Supabase will
not go below six, set six and change `CODE_LENGTH` in
`app/src/screens/verify.tsx` to match. **The app and Auth must agree**, or a
driver gets a Verify button that never enables.

### 3 · Point the hook at the function

Dashboard → **Authentication → Hooks → Send SMS**. Enable it, choose
**HTTPS**, and set the URI to:

```
https://dokfpgixjmjytqikpzhj.supabase.co/functions/v1/send-sms
```

Supabase generates a signing secret on that screen, in the form
`v1,whsec_…`. Copy it.

### 4 · Give the function its four secrets

Never in the repository, never in chat, never in a commit:

```sh
supabase secrets set --project-ref dokfpgixjmjytqikpzhj \
  KAIROS_API_KEY=... \
  KAIROS_API_SECRET=... \
  KAIROS_SENDER_ID=SPERO \
  SEND_SMS_HOOK_SECRET='v1,whsec_...'
```

If you changed the OTP length in step 2, add `SPERO_OTP_DIGITS=6` so the
function can warn when the two have drifted apart.

The function is already deployed with JWT verification **off**, which is
correct: Supabase Auth calls it without a user token, and the standard-webhooks
signature is what proves the caller is Auth. The function refuses outright if
the signing secret is unset rather than skipping the check — an unverified
caller could otherwise send any text to any number at Spero's cost.

### 5 · Take the development door out

`app/src/app/dev-sign-in.tsx` and the email door exist only because no SMS
could be sent. Once a real code arrives on a real phone, delete them and the
`EXPO_PUBLIC_DEV_DRIVER_*` variables with them.

## What a driver receives

> **417 29 is your SPERO code. It expires shortly. SPERO will never ask you
> for this code or for your MoMo PIN.**

That second sentence is doing real work. The commonest way a Ghanaian mobile
money account is emptied is a phone call from someone claiming to be the
service, asking for a code. Putting the denial in the same message as the code
means a driver has read it before anyone can ask.

## What is deliberately not logged

Not the code, not the API key, not the signing secret, and not the whole phone
number — the function logs the last four digits and nothing else. Function
logs are readable by anyone with project access, and a log line carrying a live
OTP is a log line that can sign someone in.

## When it goes wrong

| What you see | What it means |
| --- | --- |
| `401 signature` | The hook secret in the dashboard and the one in `SEND_SMS_HOOK_SECRET` are not the same. |
| `500 SEND_SMS_HOOK_SECRET is not set` | Step 4 was skipped. The function refuses rather than accepting unverified callers. |
| `502 the SMS provider refused the message` | Kairos said no. Usually an unapproved sender ID or an empty balance; the function logs their own words. |
| `502 could not be reached` | Kairos timed out at eight seconds. Auth will report a failure to the driver and the code is simply never used. |
| The code arrives but Verify never enables | The app's `CODE_LENGTH` and Auth's OTP length disagree. See step 2. |

## Cost, and the thing to watch

Every code costs a message. An open sign-in form is a way for someone to spend
Spero's SMS balance a cedi at a time, so before launch:

* keep Supabase's own rate limit on OTPs per hour (Authentication → Rate
  Limits) at something sane;
* watch the Kairos balance — the package exposes
  `/external/account/balance`, and the console's Today screen is the right
  place for it to appear once that screen exists.


---

## Turning it on, and the two settings that must agree

Everything above is configured and verified. Sign-up stays blocked until the
Phone provider itself is enabled, and it will break on the first real code
unless the OTP length is changed at the same time.

**Supabase dashboard → Authentication → Sign In / Providers → Phone**

1. **Enable the Phone provider.** Without it Auth refuses `POST /otp` outright
   with `phone_provider_disabled` — "400: Unsupported phone provider" — and the
   SMS hook is never called at all. The banner saying SMS provider settings are
   disabled in favour of hooks refers to the Twilio credential fields, not to
   this toggle.

2. **Leave the OTP length at 6.** The design system specifies five and
   Supabase will not issue five: the SMS OTP length has a floor of six, which
   is a platform limit rather than a setting. Auth generates the code, so Auth
   decides. The app draws six cells and `send-sms` expects six, so all three
   agree — but on Auth's number, not ours.

   The cells are elastic with 52px as their ceiling, because six at the
   designed width overflows a 390pt screen by two pixels and an iPhone SE by
   seventeen.

   `SPERO_OTP_DIGITS` overrides the function's half if Auth's floor ever
   moves.

**The approved sender ID is `SperoCharge`**, confirmed on the Kairos portal and
set as `KAIROS_SENDER_ID`. Eleven characters, which is the ceiling for an
alphanumeric sender on the Ghanaian networks.
