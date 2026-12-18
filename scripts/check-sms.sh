#!/usr/bin/env bash
#
# check-sms.sh — is the SMS path configured? Sends no SMS, costs nothing.
#
# send-sms reads its four secrets and returns BEFORE it verifies the webhook
# signature, deliberately: a missing secret must never mean "skip the check".
# That ordering makes an unsigned POST a complete configuration test. Whatever
# it answers, the request is rejected and no message leaves Kairos.
#
#   ./scripts/check-sms.sh
#
set -euo pipefail

REF="${SUPABASE_PROJECT_REF:-dokfpgixjmjytqikpzhj}"
URL="https://${REF}.supabase.co/functions/v1/send-sms"

printf '\nProbing %s\n\n' "$URL"

BODY="$(mktemp)"; trap 'rm -f "$BODY"' EXIT
CODE="$(curl -s -m 20 -o "$BODY" -w '%{http_code}' -X POST "$URL" \
  -H 'Content-Type: application/json' \
  --data '{"probe":"configuration check, unsigned on purpose"}' || echo 000)"

printf 'HTTP %s  %s\n\n' "$CODE" "$(cat "$BODY")"

case "$CODE" in
  401)
    echo "✓ CONFIGURED. All four secrets are set and the function rejected an"
    echo "  unsigned caller, which is exactly what it should do. Whether SMS"
    echo "  actually ARRIVES now depends on two things this cannot see: that the"
    echo "  Auth hook points at send-sms, and that KAIROS_SENDER_ID is the"
    echo "  string Kairos approved. Test by signing in on a real phone."
    ;;
  500)
    echo "✗ A secret is missing — the body above names which one."
    echo "  Set it with: supabase secrets set NAME --project-ref $REF"
    ;;
  405)
    echo "✗ The function answered but refused the method. Deployed, but this"
    echo "  script sent something it did not expect — check it was not edited."
    ;;
  404)
    echo "✗ No such function. Deploy it: supabase functions deploy send-sms"
    ;;
  000)
    echo "✗ No answer at all. No network route to the project from this machine."
    ;;
  *)
    echo "? Unexpected. Read the body above."
    ;;
esac
echo
