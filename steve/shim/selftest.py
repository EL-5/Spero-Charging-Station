#!/usr/bin/env python3
"""
selftest.py — prove the shim without SteVe.

SteVe needs Docker, a JDK 25 build and a MariaDB. None of that is needed to
check the two things most likely to be wrong about this shim, both of which come
straight from the gaps in SteVe's documentation:

  1. BASE PATH DISCOVERY. The OpenAPI export declares servers as "/" while the
     web UI lives under /steve. The fake below answers 404 at /api/v1 and 200 at
     /steve/api/v1, so discovery has to actually fall through rather than take
     the first guess.

  2. THE UNVERIFIED TRANSACTION FIELD NAMES. The fake serves one page of
     transactions under plausible names and one under names nobody expected. The
     first must normalise; the second must fail LOUDLY, naming the keys it saw,
     because a silent null here becomes a wrong receipt.

It also checks that the four routes answer in the shape gateway.ts reads, and
that the bearer token is actually required.

    python3 selftest.py            # exits 0 on success, 1 on the first failure
"""

from __future__ import annotations

import asyncio
import json
import os
import sys

import aiohttp
from aiohttp import web

FAKE_PORT = 18180
SHIM_API = 18181
TOKEN = "selftest-token"

PASS, FAIL = [], []


def check(name: str, ok: bool, detail: str = "") -> None:
    (PASS if ok else FAIL).append(name)
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{'' if ok else '  — ' + detail}")


# ════════════════════════════ a fake SteVe ═════════════════════════════════
# Only the endpoints the shim touches, with the field names SteVe's OpenAPI
# export actually declares for ConnectorStatus (verified) and a deliberately
# awkward pair of shapes for Transaction (not verified).

STATUS_ROWS = {
    "connectors": [
        {"chargeBoxId": "SPR-ACC-U01", "connectorId": 1, "status": "Charging",
         "errorCode": "NoError", "statusTimestamp": "2026-09-14T14:12:00Z",
         "chargeBoxPk": 1, "ocppProtocol": "OCPP16J", "jsonAndDisconnected": False},
        {"chargeBoxId": "SPR-RDG-U01", "connectorId": 1, "status": "Faulted",
         "errorCode": "ConnectorLockFailure",
         "statusTimestamp": "2026-09-14T09:12:00Z",
         "chargeBoxPk": 8, "ocppProtocol": "OCPP16J", "jsonAndDisconnected": False},
    ]
}

# the shape we guessed at, which pick() should accept
TX_PLAUSIBLE = [{
    "id": 24091412, "chargeBoxId": "SPR-ACC-U01", "connectorId": 1,
    "ocppIdTag": "SPRD0001", "startTimestamp": "2026-09-14T13:31:00Z",
    "startValue": 24800, "stopTimestamp": "2026-09-14T14:12:00Z",
    "stopValue": 1006400, "stopReason": "Remote",
}]

# a shape nobody expected, which must fail loudly rather than quietly
TX_SURPRISING = [{
    "txPk": 999, "chargeBox": "SPR-ACC-U01", "connector": 1,
    "tag": "SPRD0001", "begunAt": "2026-09-14T13:31:00Z", "wattHoursAtStart": 1,
}]

MODE = {"transactions": TX_PLAUSIBLE}


async def fake_steve() -> web.AppRunner:
    app = web.Application()

    async def not_here(_req):                      # /api/v1/* → 404
        return web.json_response({"error": "not here"}, status=404)

    async def connected(_req):
        return web.json_response({"connectedCount": 0, "chargePoints": []})

    async def status(_req):
        return web.json_response(STATUS_ROWS)

    async def transactions(_req):
        return web.json_response(MODE["transactions"])

    async def remote(req):
        body = await req.json()
        # SteVe wants a selection list, not a bare charge point id. If the shim
        # ever stops sending one, this is where it shows up.
        if "chargePointSelectionList" not in body:
            return web.json_response({"error": "no selection list"}, status=400)
        return web.json_response({"status": "Accepted"})

    app.add_routes([
        web.get("/api/v1/statistics/connected", not_here),
        web.get("/steve/api/v1/statistics/connected", connected),
        web.get("/steve/api/v1/statistics/status", status),
        web.get("/steve/api/v1/transactions", transactions),
        web.post("/steve/api/v1/operations/RemoteStartTransaction", remote),
        web.post("/steve/api/v1/operations/RemoteStopTransaction", remote),
    ])
    runner = web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", FAKE_PORT).start()
    return runner


# ═════════════════════════════ the checks ═════════════════════════════════

async def main() -> int:
    os.environ.update({
        "STEVE_BASE": f"http://127.0.0.1:{FAKE_PORT}",
        "STEVE_USER": "admin", "STEVE_PASSWORD": "secret",
        "SHIM_TOKEN": TOKEN,
        "SHIM_API_PORT": str(SHIM_API),
        "SHIM_WS_PORT": "18081",
        "SUPABASE_URL": "", "SUPABASE_SERVICE_ROLE_KEY": "",
    })
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import app as shim                                  # noqa: E402

    fake = await fake_steve()
    shim_task = asyncio.create_task(shim.main())
    await asyncio.sleep(1.5)                            # let both bind

    base = f"http://127.0.0.1:{SHIM_API}"
    auth = {"Authorization": f"Bearer {TOKEN}"}

    try:
        async with aiohttp.ClientSession() as s:
            # 1 · the base path is discovered, not assumed
            async with s.get(f"{base}/health", headers=auth) as r:
                h = await r.json()
            check("base path falls through /api/v1 to /steve/api/v1",
                  h.get("steve_api", "").endswith("/steve/api/v1"),
                  f"got {h.get('steve_api')!r}")

            # 2 · the token is required
            async with s.get(f"{base}/connector-status") as r:
                check("an unauthenticated read is refused", r.status == 401,
                      f"HTTP {r.status}")

            # 3 · connector status, in our vocabulary
            async with s.get(f"{base}/connector-status", headers=auth) as r:
                rows = (await r.json()).get("rows", [])
            ok = (len(rows) == 2
                  and rows[0]["charge_point"] == "SPR-ACC-U01"
                  and rows[0]["ocpp_connector_id"] == 1
                  and rows[0]["op_state"] == "Charging"
                  and rows[0]["error_code"] is None            # NoError → null
                  and rows[1]["error_code"] == "ConnectorLockFailure")
            check("connector status renamed and NoError dropped", ok, json.dumps(rows[:1]))

            # 4 · since= filters
            async with s.get(f"{base}/connector-status",
                             params={"since": "2026-09-14T12:00:00Z"}, headers=auth) as r:
                rows = (await r.json()).get("rows", [])
            check("since= drops the older report", len(rows) == 1,
                  f"{len(rows)} rows back")

            # 5 · transactions under the names we guessed
            async with s.get(f"{base}/transactions", headers=auth) as r:
                rows = (await r.json()).get("rows", [])
            ok = (len(rows) == 1
                  and rows[0]["ocpp_transaction_id"] == 24091412
                  and rows[0]["id_tag"] == "SPRD0001"
                  and rows[0]["meter_start_wh"] == 24800
                  and rows[0]["meter_stop_wh"] == 1006400)
            check("transactions normalise under the expected names", ok,
                  json.dumps(rows[:1]))

            # 6 · and fail LOUDLY under names nobody expected
            MODE["transactions"] = TX_SURPRISING
            async with s.get(f"{base}/transactions", headers=auth) as r:
                out = await r.json()
                code = r.status
            err = out.get("error", "")
            ok = (code == 500 and "none of" in err
                  and "txPk" in err and "begunAt" in err)
            check("an unexpected transaction shape names the keys it saw",
                  ok, f"HTTP {code}: {err[:160]}")
            MODE["transactions"] = TX_PLAUSIBLE

            # 7 · remote start reaches SteVe in the shape IT wants
            async with s.post(f"{base}/remote-start", headers=auth, json={
                "chargePointId": "SPR-ACC-U01", "connectorId": 1,
                "idTag": "SPRD0001",
            }) as r:
                out = await r.json()
            check("remote-start sends a selection list and reports Accepted",
                  out.get("status") == "Accepted", json.dumps(out))

            # 8 · remote stop likewise
            async with s.post(f"{base}/remote-stop", headers=auth, json={
                "chargePointId": "SPR-ACC-U01", "transactionId": 24091412,
            }) as r:
                out = await r.json()
            check("remote-stop reports Accepted", out.get("status") == "Accepted",
                  json.dumps(out))
    finally:
        shim_task.cancel()
        await fake.cleanup()

    print(f"\n{len(PASS)} passed, {len(FAIL)} failed")
    return 1 if FAIL else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
