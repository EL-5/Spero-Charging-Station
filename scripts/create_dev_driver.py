#!/usr/bin/env python3
"""Create a DEVELOPMENT sign-in for one seeded driver, and link it.

Why this exists
───────────────
The production sign-in is a phone OTP: the number is the account, the wallet and
the MoMo identity. That path needs an SMS provider, which is a commercial
dependency (Twilio, MessageBird or Vonage, plus a Ghanaian sender ID) and is not
configured — the project reports `"phone": false`.

Until it is, nobody can sign in, so nothing past the sign-in screen can be built
or verified. This creates ONE email+password account for a seeded driver persona
so the charge flow can be exercised end to end against the real database.

It is not the product's sign-in and must never become it. The app renders its
email screen only under `__DEV__`.

Usage
─────
    export SUPABASE_URL=https://<project-ref>.supabase.co
    export SUPABASE_SERVICE_ROLE_KEY=<the service_role secret>

    python3 scripts/create_dev_driver.py                  # show the plan
    python3 scripts/create_dev_driver.py --yes            # do it
    python3 scripts/create_dev_driver.py --yes --env app/.env   # and record it

Safe to run twice: an existing account is linked rather than duplicated, and a
driver that already has an auth_uid is left alone. The service key and the
generated password are never printed.
"""

import argparse
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request

TIMEOUT = 30

# The persona the dev account attaches to. Theophilus is first in the seed and
# already has a wallet and sessions behind him, so the screens have something
# true to show.
DRIVER_MSISDN = "+233245128842"
DEV_EMAIL = "dev.driver@spero.test"


def die(msg: str) -> None:
    print(f"error: {msg}", file=sys.stderr)
    raise SystemExit(1)


def env() -> tuple[str, str]:
    url = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not url:
        die("SUPABASE_URL is not set (https://<project-ref>.supabase.co)")
    if not key:
        die("SUPABASE_SERVICE_ROLE_KEY is not set")
    if not url.startswith("https://"):
        die("SUPABASE_URL must be https")
    return url, key


def call(url: str, key: str, path: str, method: str = "GET", body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"{url}{path}",
        data=data,
        method=method,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            raw = r.read().decode()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        detail = e.read().decode()[:300]
        die(f"{method} {path} -> {e.code}: {detail}")


def find_user(url: str, key: str, email: str) -> str | None:
    page = call(url, key, "/auth/v1/admin/users?per_page=200")
    for u in (page or {}).get("users", []):
        if (u.get("email") or "").lower() == email.lower():
            return u["id"]
    return None


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--yes", action="store_true", help="apply; without it nothing is written")
    ap.add_argument("--env", metavar="PATH",
                    help="also record the credentials in this .env file (mode 600)")
    a = ap.parse_args()

    url, key = env()

    driver = call(url, key,
                  f"/rest/v1/drivers?msisdn=eq.{urllib.parse.quote(DRIVER_MSISDN)}"
                  "&select=id,first_name,auth_uid")
    if not driver:
        die(f"no driver with msisdn {DRIVER_MSISDN} — is the seed applied?")
    d = driver[0]

    print(f"driver   {d['first_name']} ({DRIVER_MSISDN})")
    print(f"account  {DEV_EMAIL}")
    print(f"linked   {'yes, already' if d.get('auth_uid') else 'no'}")

    if not a.yes:
        print("\nnothing written. re-run with --yes")
        return 0

    uid = find_user(url, key, DEV_EMAIL)
    password = None

    if uid:
        print("account already exists — linking it")
    else:
        # 32 bytes of urandom. Never printed; only ever written to a mode-600
        # file the caller names, which is gitignored.
        password = secrets.token_urlsafe(24)
        made = call(url, key, "/auth/v1/admin/users", "POST", {
            "email": DEV_EMAIL,
            "password": password,
            "email_confirm": True,
            "user_metadata": {"purpose": "development sign-in — not a customer"},
        })
        uid = made["id"]
        print("account created")

    if d.get("auth_uid") != uid:
        call(url, key, f"/rest/v1/drivers?id=eq.{d['id']}", "PATCH", {"auth_uid": uid})
        print("drivers.auth_uid linked")
    else:
        print("drivers.auth_uid already correct")

    if a.env:
        if password is None:
            print(f"\nnote: the account already existed, so its password is not known here "
                  f"and {a.env} was not touched. Delete the user and re-run to rotate it.")
        else:
            path = os.path.abspath(a.env)
            text = open(path).read() if os.path.exists(path) else ""
            text = re.sub(r"(?m)^EXPO_PUBLIC_DEV_DRIVER_(EMAIL|PASSWORD)=.*\n?", "", text)
            if text and not text.endswith("\n"):
                text += "\n"
            text += (f"EXPO_PUBLIC_DEV_DRIVER_EMAIL={DEV_EMAIL}\n"
                     f"EXPO_PUBLIC_DEV_DRIVER_PASSWORD={password}\n")
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w") as f:
                f.write(text)
            print(f"recorded in {a.env} (mode 600, gitignored) — not printed here")

    print("\ndone. This is a development account on a development project. "
          "Delete it before anyone real uses this system.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
