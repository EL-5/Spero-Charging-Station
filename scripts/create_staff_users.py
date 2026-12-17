#!/usr/bin/env python3
"""Create the console sign-ins for SPERO Control, and link them to staff.

Why this exists
───────────────
`staff.auth_uid` references `auth.users(id)`. On a real Supabase project that
table is empty until somebody signs up or is invited, so the seed leaves the
column null (see supabase/seed_cloud.sql) and nothing in the console can
resolve a role until the accounts exist.

This creates them the way Supabase intends — through the Auth admin API, so the
user gets a real identity row and can sign in with a phone OTP — and then writes
the resulting uid back onto the matching staff row. The phone number IS the
match: a person who later signs in with the same number lands on the account
this script made, rather than getting a second one that the console does not
recognise.

It does NOT create driver accounts. Drivers sign themselves up in the app, and
the eight in the seed are prototype personas, not customers. A driver's
`auth_uid` is attached by the sign-up flow, not from here.

Usage
─────
    export SUPABASE_URL=https://<project-ref>.supabase.co
    export SUPABASE_SERVICE_ROLE_KEY=<the service_role secret>

    python3 scripts/create_staff_users.py             # show the plan, write nothing
    python3 scripts/create_staff_users.py --yes       # do it

Safe to run twice: a staff row that already has an auth_uid is skipped, and a
phone number that already has an account is linked rather than duplicated. The
service key is read from the environment and never printed.

Needs nothing but the Python standard library.
"""

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

TIMEOUT = 30


def die(msg):
    print(f"error: {msg}", file=sys.stderr)
    raise SystemExit(1)


def env():
    url = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not url:
        die("SUPABASE_URL is not set (https://<project-ref>.supabase.co)")
    if not key:
        die("SUPABASE_SERVICE_ROLE_KEY is not set")
    if not url.startswith("https://"):
        die("SUPABASE_URL must be https")
    return url, key


def call(url, key, path, method="GET", body=None, headers=None):
    req = urllib.request.Request(url + path, method=method)
    req.add_header("apikey", key)
    req.add_header("Authorization", "Bearer " + key)
    req.add_header("Content-Type", "application/json")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data, timeout=TIMEOUT) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:400]
        die(f"{method} {path} -> HTTP {e.code}: {detail}")
    except urllib.error.URLError as e:
        die(f"{method} {path} -> {e.reason}")


def e164(msisdn):
    """Supabase stores a phone without the leading +; compare on that form."""
    return (msisdn or "").lstrip("+")


def main():
    go = "--yes" in sys.argv[1:]
    url, key = env()

    roster = call(url, key, "/rest/v1/staff"
                  "?select=id,name,msisdn,role,auth_uid&order=role")
    if not roster:
        die("the staff table is empty — apply the seed first")

    existing = {}
    page = 1
    while True:
        batch = call(url, key, f"/auth/v1/admin/users?page={page}&per_page=200")
        users = (batch or {}).get("users", [])
        for u in users:
            if u.get("phone"):
                existing[e164(u["phone"])] = u["id"]
        if len(users) < 200:
            break
        page += 1

    print(f"{len(roster)} staff rows · {len(existing)} existing accounts with a phone\n")

    plan, linked, created, skipped = [], 0, 0, 0
    for s in roster:
        phone = e164(s["msisdn"])
        if s["auth_uid"]:
            plan.append((s, "already linked", s["auth_uid"]))
            skipped += 1
        elif phone in existing:
            plan.append((s, "link existing account", existing[phone]))
            linked += 1
        else:
            plan.append((s, "create account and link", None))
            created += 1

    width = max(len(s["name"]) for s in roster)
    for s, what, uid in plan:
        print(f"  {s['name']:<{width}}  {s['role']:<10}  {s['msisdn']:<14}  "
              f"{what}{'  ' + uid if uid else ''}")

    print(f"\n{created} to create · {linked} to link · {skipped} already done")

    if not go:
        print("\nNothing written. Re-run with --yes to apply.")
        return

    print()
    for s, what, uid in plan:
        if what == "already linked":
            continue
        if uid is None:
            made = call(url, key, "/auth/v1/admin/users", "POST", {
                "phone": s["msisdn"],
                "phone_confirm": True,
                "user_metadata": {"name": s["name"], "spero_role": s["role"]},
            })
            uid = made["id"]
            print(f"  created  {s['name']}  {uid}")
        call(url, key,
             "/rest/v1/staff?id=eq." + urllib.parse.quote(s["id"]),
             "PATCH", {"auth_uid": uid}, {"Prefer": "return=minimal"})
        print(f"  linked   {s['name']}  -> staff.auth_uid")

    unlinked = [r for r in call(url, key,
                "/rest/v1/staff?select=name,auth_uid&auth_uid=is.null") or []]
    if unlinked:
        die("still unlinked after the run: "
            + ", ".join(r["name"] for r in unlinked))
    print("\nEvery staff row now has an auth_uid. "
          "Section C of scripts/verify.sql will resolve each role from the "
          "database and can be re-run against this project.")


if __name__ == "__main__":
    main()
