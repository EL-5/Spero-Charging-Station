#!/usr/bin/env bash
#
# ios-doctor.sh — is this Mac ready to build SPERO for iOS?
#
# Every check here is something that fails a build AFTER several minutes of
# compiling, which is the worst time to find out. Run it first.
#
#   ./scripts/ios-doctor.sh
#
set -uo pipefail
cd "$(dirname "$0")/.."

ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$*"; FAIL=1; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
FAIL=0

say "SPERO · iOS build preflight"

# ── the machine ────────────────────────────────────────────────────────────
[[ "$(uname)" == "Darwin" ]] || { bad "This is not a Mac. iOS builds need macOS."; exit 1; }
ok "macOS $(sw_vers -productVersion) on $(uname -m)"

# ── Xcode itself ───────────────────────────────────────────────────────────
if ! command -v xcodebuild >/dev/null; then
  bad "xcodebuild not found — open Xcode once so it installs its components"
else
  DEV="$(xcode-select -p 2>/dev/null || true)"
  if [[ "$DEV" == *"CommandLineTools"* ]]; then
    bad "xcode-select points at the Command Line Tools, not Xcode."
    printf '      sudo xcode-select -s /Applications/Xcode.app/Contents/Developer\n'
  else
    ok "Xcode $(xcodebuild -version 2>/dev/null | head -1 | awk '{print $2}') at $DEV"
  fi
  # The licence blocks every build until it is accepted, with an error that
  # does not mention licences.
  if ! xcodebuild -checkFirstLaunchStatus >/dev/null 2>&1; then
    warn "Xcode wants its first-launch components:  sudo xcodebuild -runFirstLaunch"
  fi
fi

# ── CocoaPods — expo prebuild runs `pod install` and stops dead without it ──
if command -v pod >/dev/null; then
  ok "CocoaPods $(pod --version 2>/dev/null)"
else
  bad "CocoaPods not installed:  brew install cocoapods"
fi

# ── a signing identity. A FREE Apple ID is enough for a 7-day build. ───────
IDENT="$(security find-identity -v -p codesigning 2>/dev/null | grep -c 'Apple Develop' || true)"
if [[ "${IDENT:-0}" -gt 0 ]]; then
  ok "$IDENT code-signing identity(ies) in the keychain"
else
  warn "No signing identity yet. Xcode > Settings > Accounts, add your Apple ID."
  warn "A free account works and signs for 7 days at a time."
fi

# ── a phone, or the simulator ──────────────────────────────────────────────
DEVS="$(xcrun xctrace list devices 2>/dev/null | sed -n '/^== Devices ==/,/^== /p' \
        | grep -v Simulator | grep -cE '\([0-9A-Fa-f-]{8,}\)' || true)"
if [[ "${DEVS:-0}" -gt 0 ]]; then
  ok "$DEVS physical device(s) visible"
else
  warn "No iPhone visible. Plug it in, unlock it, and Trust This Computer."
  warn "On iOS 16+: Settings > Privacy & Security > Developer Mode, then reboot."
  warn "Without one you can still build for the Simulator — but it has NO CAMERA,"
  warn "so the bay scanner cannot be tested there."
fi

# ── the project ────────────────────────────────────────────────────────────
cd app || { bad "no app/ directory"; exit 1; }
[[ -d node_modules ]] && ok "node_modules present" || bad "run: npm install (in app/)"
BID="$(python3 -c "import json;print(json.load(open('app.json'))['expo']['ios']['bundleIdentifier'])" 2>/dev/null)"
[[ -n "$BID" ]] && ok "bundle identifier $BID" || bad "no ios.bundleIdentifier in app.json"
if [[ "$BID" == "com.verve.sperocharge" ]]; then
  warn "That is still the placeholder. Fine for a development build; decide the"
  warn "real one before anything goes to TestFlight — it cannot be changed after."
fi
grep -q 'EXPO_PUBLIC_SUPABASE_URL' .env 2>/dev/null \
  && ok ".env present" || bad "app/.env is missing"

say $([[ "$FAIL" -eq 0 ]] && echo "Ready to build" || echo "Fix the ✗ lines first")
[[ "$FAIL" -eq 0 ]] && cat <<'NEXT'

  On your iPhone (camera works, scanner testable):
      cd app && npx expo run:ios --device

  In the Simulator (no camera, but everything else):
      cd app && npx expo run:ios

  The first build takes 10-20 minutes — it compiles MapLibre and the camera
  from source. Later builds are minutes. You only need to repeat it when a
  NATIVE dependency changes; JavaScript changes reload over Metro as usual.
NEXT
exit $FAIL
