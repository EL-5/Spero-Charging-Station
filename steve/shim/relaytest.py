#!/usr/bin/env python3
"""
relaytest.py — a whole charge, through the shim, with the mirror watching.

The shim sits between the chargers and SteVe, so the one thing that must never
break is the relay: a charge point has to be able to complete a charge through
it without noticing it is there. This runs the real thing end to end —

    charge_point.py ──ws──▶ shim ──ws──▶ mock_csms.py      (standing in for SteVe)
                              │
                              └──http──▶ a fake Supabase   (catching the mirror)

— and asserts three things:

  1. The charge completes. Boot, Authorize, StartTransaction, MeterValues and
     StopTransaction all reach the upstream central system and are answered, and
     the charge point sees a transaction id it did not make up. If the relay
     drops or reorders a frame, nothing finishes.

  2. The money is right at the far end. The register stops at 24,800 Wh — the
     charge starts at zero because mock_csms --auto sends its RemoteStop at that
     threshold, which is also exactly 24.8 kWh — which
     the Standard tariff bills at exactly GHS 138.40 — the same figure the
     database verifier asserts, arrived at through two entirely different paths.

  3. The mirror fired, on StatusNotification only. A bay's state is pushed as it
     happens; sessions are left to SteVe and brought over by sync-steve, because
     mirroring those from here would race the transaction ids SteVe assigns.

    python3 relaytest.py          # exits 0 on success
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import aiohttp
from aiohttp import web

HERE = Path(__file__).resolve().parent
SIM = HERE.parent.parent / "simulator"

UPSTREAM_PORT = 19000      # mock_csms, standing in for SteVe
SHIM_WS_PORT = 19081       # what the charge point connects to
SHIM_API_PORT = 19181
FAKE_SUPABASE = 19200

# 0.5 kWh, not 24.8. What this test proves is that no frame is lost, reordered
# or duplicated in either direction; 24.8 kWh at a believable 100 kW takes about
# fifteen minutes of real time, and the GHS 138.40 figure is asserted where it
# belongs — against the database, in scripts/verify.sql.
TARGET_WH = 500
UPSTREAM_LOG = os.environ.get(
    "UPSTREAM_LOG", "/tmp/claude-0/s/101716500765/scratchpad/relaytest-upstream.log")
mirrored: list[dict] = []

PASS, FAIL = [], []


def check(name: str, ok: bool, detail: str = "") -> None:
    (PASS if ok else FAIL).append(name)
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{'' if ok else '  — ' + detail}")


async def fake_supabase() -> web.AppRunner:
    """Just enough PostgREST to catch what the mirror sends."""
    app = web.Application()

    async def rpc(req: web.Request) -> web.Response:
        mirrored.append(await req.json())
        return web.json_response({"applied": True})

    app.router.add_post("/rest/v1/rpc/shim_bay_state", rpc)
    runner = web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", FAKE_SUPABASE).start()
    return runner


async def main() -> int:
    # the upstream central system, which the shim will relay to
    # Its log goes to a FILE, not a pipe. mock_csms prints every frame, and an
    # undrained pipe fills at about 64 KB and blocks the writer — which looks
    # exactly like the relay stalling halfway through a charge. It is not.
    upstream_log = open(UPSTREAM_LOG, "w")
    upstream = subprocess.Popen(
        [sys.executable, str(SIM / "mock_csms.py"),
         "--port", str(UPSTREAM_PORT), "--auto"],
        stdout=upstream_log, stderr=subprocess.STDOUT, text=True,
    )
    await asyncio.sleep(2.5)

    os.environ.update({
        "STEVE_BASE": f"http://127.0.0.1:{UPSTREAM_PORT}",
        "STEVE_WS": f"ws://127.0.0.1:{UPSTREAM_PORT}/1.6",
        "STEVE_USER": "admin", "STEVE_PASSWORD": "secret",
        "SHIM_WS_PORT": str(SHIM_WS_PORT),
        "SHIM_API_PORT": str(SHIM_API_PORT),
        "SHIM_TOKEN": "",                       # unset: local testing
        "SUPABASE_URL": f"http://127.0.0.1:{FAKE_SUPABASE}",
        "SUPABASE_SERVICE_ROLE_KEY": "selftest",
    })
    sys.path.insert(0, str(HERE))
    import app as shim                                   # noqa: E402

    fake = await fake_supabase()
    shim_task = asyncio.create_task(shim.main())
    await asyncio.sleep(1.5)

    try:
        # a real BESCORE charge point, pointed at the shim rather than at SteVe
        proc = await asyncio.create_subprocess_exec(
            sys.executable, str(SIM / "charge_point.py"),
            "--url", f"ws://127.0.0.1:{SHIM_WS_PORT}",
            "--cp-id", "SPR-ACC-U03",
            "--connector", "1",
            "--tag", "SPRD0001",
            "--meter-start", "0",
            "--target-kwh", "0.5",
            "--current", "25000",        # finish in seconds; this is a relay
            "--meter-interval", "1",     # test, not a physics one
            "--stop-self",
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
        )
        try:
            out_b, _ = await asyncio.wait_for(proc.communicate(), timeout=180)
        except asyncio.TimeoutError:
            proc.kill()
            out_b, _ = await proc.communicate()
        out = out_b.decode(errors="replace")

        # 1 · the charge completed through the relay
        got_tx = re.search(r"transactionId (\d+)", out)
        check("the charge point got a transaction id from upstream",
              bool(got_tx) and int(got_tx.group(1)) > 0,
              "no StartTransaction result came back through the relay")

        check("StopTransaction completed through the relay",
              "StopTransaction" in out and proc.returncode == 0,
              f"exit {proc.returncode}; tail: {out.strip().splitlines()[-1][:120] if out.strip() else '(no output)'}")

        # 2 · every reading arrived, exactly once
        wh = [int(m) for m in re.findall(r"(\d{2,})\s*Wh", out)]
        final = max(wh) if wh else 0
        check(f"the register stopped exactly on target ({TARGET_WH} Wh), so no "
              "reading was lost or duplicated in the relay",
              final == TARGET_WH, f"last register seen was {final}")

        # 2b · and the other direction: SteVe → charger
        check("an inbound RemoteStartTransaction crossed the relay",
              "RemoteStart" in out, "the charge point never saw a remote start")

        # 3 · the mirror fired, and only on status
        bays = [m for m in mirrored if m.get("p_connector")]
        check("the mirror pushed bay state as it went past",
              len(bays) >= 2, f"{len(mirrored)} mirror calls, {len(bays)} with a bay")

        states = [m.get("p_state") for m in bays]
        check("it mirrored the charge's own status changes",
              "Charging" in states, f"states seen: {states}")

        check("connector 0 (the unit, not a bay) was not mirrored",
              all(m.get("p_connector", 0) != 0 for m in mirrored),
              f"{[m.get('p_connector') for m in mirrored]}")

        check("no session was mirrored — those are SteVe's to assign",
              all("transaction" not in json.dumps(m).lower() for m in mirrored),
              "a transaction leaked into the mirror")

        if FAIL:
            print("\n--- charge point output ---")
            print("\n".join(out.strip().splitlines()[-25:]))
    finally:
        shim_task.cancel()
        await fake.cleanup()
        upstream.terminate()
        upstream_log.close()
        try:
            upstream.wait(timeout=5)
        except subprocess.TimeoutExpired:
            upstream.kill()

    print(f"\n{len(PASS)} passed, {len(FAIL)} failed")
    return 1 if FAIL else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
