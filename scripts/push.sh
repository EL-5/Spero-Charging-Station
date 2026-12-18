#!/usr/bin/env bash
#
# push.sh — send this repo's commits to GitHub, from this machine.
#
# Why a script: the assistant's sandbox can clone and fetch from GitHub but
# cannot push, so commits pile up locally. This is the one step that has to run
# on your Mac. It changes nothing — it only sends what is already committed.
#
#   ./scripts/push.sh            # show what would go, ask, then push
#   ./scripts/push.sh --yes      # skip the question (for a habit, not a hurry)
#
set -euo pipefail

cd "$(dirname "$0")/.."
REPO="$(pwd)"

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
note() { printf '  %s\n' "$*"; }
die()  { printf '\n\033[31m%s\033[0m\n\n' "$*" >&2; exit 1; }

ASSUME_YES=0
[[ "${1:-}" == "--yes" || "${1:-}" == "-y" ]] && ASSUME_YES=1

# ── 0 · a stray lock file from an interrupted commit stops everything else ──
# These appear when a git command is killed partway through, and every later
# git command then fails with "File exists". Clearing them is safe: a lock with
# no git process behind it is just litter.
shopt -s nullglob
for lock in .git/*.lock; do
  note "clearing a stale lock: ${lock#.git/}"
  rm -f "$lock"
done
shopt -u nullglob

# ── 1 · where are we ───────────────────────────────────────────────────────
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
[[ "$BRANCH" == "HEAD" ]] && die "You are on a detached HEAD. Check out a branch first."

git remote get-url origin >/dev/null 2>&1 || die "No 'origin' remote is set."
REMOTE_URL="$(git remote get-url origin)"

say "SPERO — pushing $BRANCH"
note "repo:   $REPO"
note "remote: $REMOTE_URL"

# ── 2 · anything uncommitted is NOT going, and you should know that ─────────
if ! git diff --quiet || ! git diff --cached --quiet; then
  say "Uncommitted changes — these will NOT be pushed"
  git status --short
  note ""
  note "Commit them first if they belong in this push."
fi

# ── 3 · what is actually going ─────────────────────────────────────────────
git fetch origin "$BRANCH" --quiet 2>/dev/null || true

UPSTREAM="origin/$BRANCH"
if git rev-parse --verify --quiet "$UPSTREAM" >/dev/null; then
  AHEAD="$(git rev-list --count "$UPSTREAM..HEAD")"
  BEHIND="$(git rev-list --count "HEAD..$UPSTREAM")"
else
  AHEAD="$(git rev-list --count HEAD)"
  BEHIND=0
  note "branch $BRANCH is not on the remote yet — it will be created"
fi

if [[ "$BEHIND" -gt 0 ]]; then
  say "The remote has $BEHIND commit(s) you do not have"
  git --no-pager log --oneline "HEAD..$UPSTREAM"
  note ""
  die "Run 'git pull --rebase origin $BRANCH' first, then this script again.
This script will not force anything — force-pushing is how work disappears."
fi

if [[ "$AHEAD" -eq 0 ]]; then
  say "Nothing to push — $BRANCH already matches the remote."
  exit 0
fi

say "$AHEAD commit(s) to push"
git --no-pager log --oneline --no-decorate "${UPSTREAM}..HEAD" 2>/dev/null \
  || git --no-pager log --oneline --no-decorate

say "Files touched"
git --no-pager diff --stat "${UPSTREAM}..HEAD" 2>/dev/null | tail -20 || true

# ── 4 · a last look at what is in them, for secrets ─────────────────────────
# Not a scanner — a tripwire. It looks only at the lines these commits ADD, and
# only for shapes that are a secret rather than words that mention one. A bare
# `service_role` is a Postgres role name and appears in every grant we write; a
# JWT, a private key block or a key being ASSIGNED to something is not.
LEAKS="$(git diff "${UPSTREAM}..HEAD" 2>/dev/null \
  | grep -E '^\+' \
  | grep -Eiv '^\+\+\+' \
  | grep -E 'eyJhbGciOi[A-Za-z0-9_-]{10,}|BEGIN [A-Z ]*PRIVATE KEY|sk_live_[A-Za-z0-9]{8,}|(SERVICE_ROLE_KEY|SECRET_KEY|API_SECRET|ACCESS_TOKEN|PASSWORD)[A-Z_]*[[:space:]]*[:=][[:space:]]*[A-Za-z0-9+/_.-]{12,}' \
  || true)"
if [[ -n "$LEAKS" ]]; then
  say "STOP — these commits add lines that look like secrets"
  printf '%s\n' "$LEAKS" | head -10 | sed 's/^/  /'
  note ""
  die "Check these before pushing. If it is a real key, it must be rotated and
the commit rewritten — a key pushed to GitHub is a key that has left the building."
fi

# ── 5 · go ─────────────────────────────────────────────────────────────────
if [[ "$ASSUME_YES" -eq 0 ]]; then
  printf '\nPush these %s commit(s) to %s? [y/N] ' "$AHEAD" "$BRANCH"
  read -r reply || reply=""
  [[ "$reply" =~ ^[Yy]$ ]] || { say "Left alone. Nothing was pushed."; exit 0; }
fi

say "Pushing"
git push -u origin "$BRANCH"

say "Done"
note "$(git rev-parse --short HEAD) is now on origin/$BRANCH"
