#!/usr/bin/env bash
#
# set-sms-secrets.sh — set the four SMS secrets, then check them.
#
# Values are typed at a silent prompt, written to a mode-600 temp file, handed
# to the CLI with --env-file, and the file is shredded. Nothing reaches your
# shell history, and nothing is visible in `ps` to anyone else on the machine —
# which `supabase secrets set NAME=value` on a command line is.
#
# Press ENTER at any prompt to leave that secret as it is.
#
#   ./scripts/set-sms-secrets.sh
#
set -euo pipefail
cd "$(dirname "$0")/.."

REF="${SUPABASE_PROJECT_REF:-dokfpgixjmjytqikpzhj}"

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
note() { printf '  %s\n' "$*"; }

command -v supabase >/dev/null || { echo "The supabase CLI is not installed."; exit 1; }

ENVF="$(mktemp)"
chmod 600 "$ENVF"
cleanup() {
  if command -v shred >/dev/null; then shred -u "$ENVF" 2>/dev/null || rm -f "$ENVF"
  else rm -f "$ENVF"; fi
}
trap cleanup EXIT INT TERM

say "SMS secrets for project $REF"
note "Typing is hidden. ENTER alone leaves a secret unchanged."
note ""

ask() {           # ask VAR "prompt" [hidden]
  local var="$1" prompt="$2" hidden="${3:-yes}" value=""
  if [[ "$hidden" == "yes" ]]; then
    printf '  %-26s ' "$prompt"; read -rs value || value=""; printf '\n'
  else
    printf '  %-26s ' "$prompt"; read -r value || value=""
  fi
  [[ -z "$value" ]] && { note "    (unchanged)"; return; }
  printf '%s=%s\n' "$var" "$value" >> "$ENVF"
}

ask KAIROS_API_KEY        "Kairos API key:"
ask KAIROS_API_SECRET     "Kairos API secret:"
ask KAIROS_SENDER_ID      "Approved sender id:"   no
ask SEND_SMS_HOOK_SECRET  "Hook secret (v1,whsec_...):"

if [[ ! -s "$ENVF" ]]; then
  say "Nothing entered. No secret was changed."
  exit 0
fi

say "Setting $(wc -l < "$ENVF" | tr -d ' ') secret(s)"
supabase secrets set --env-file "$ENVF" --project-ref "$REF"
cleanup; trap - EXIT INT TERM

say "Edge Functions take a few seconds to pick up new secrets"
sleep 8

exec ./scripts/check-sms.sh
