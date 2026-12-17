#!/usr/bin/env python3
"""
faults.py — the things that go wrong, as real OCPP 1.6J traffic.

charge_point.py proves a charge works. This proves the other half: that the
control centre turns a charger's misbehaviour into the five plain-English rows
the console shows, and turns a whole site going dark into ONE row rather than
one per bay.

Each scenario is named after what a person would say happened, not after the
vendor code, because that is how the console says it too:

  cable-lock        The cable will not lock.              ConnectorLockFailure
  overheat          Unit ran hot and reduced power.       HighTemperature, then
                                                          clears itself
  no-draw           Session not drawing, no readings.     no error code at all,
                                                          which is the hard case
  site-outage       No answer from the whole site.        no message at all —
                                                          two units stop
                                                          answering within 40 s
  firmware-behind   Firmware behind the minimum.          V1.0.4 at boot
  ground-fault      Earth fault, bay locked out.          GroundFailure, stays

The two that carry no vendor code are the interesting ones. A bay that reports
Charging while drawing 0 W for ten minutes is broken, and nothing in OCPP says
so; the control centre has to infer it. A site that has stopped answering sends
nothing at all, and the only evidence is the absence of heartbeats — which is
why site-outage is the one scenario that ends by going quiet rather than by
sending something.

Run the mock central system first:
    python3 mock_csms.py --port 9000 &
    python3 faults.py --url ws://127.0.0.1:9000/1.6 --scenario cable-lock

Against SteVe:
    python3 faults.py --url ws://10.0.0.5:8180/steve/websocket/CentralSystemService \
                      --scenario site-outage

Nothing here is a BESCORE behaviour we were told about. The error codes are
OCPP 1.6's own enumeration, which is what a compliant charger sends; the
sequencing is the standard's. It is a stand-in for firmware, not a model of it.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import sys
from contextlib import suppress
from datetime import datetime, timezone

import websockets
from ocpp.v16 import ChargePoint as Cp
from ocpp.v16 import call
from ocpp.v16.enums import ChargePointErrorCode, ChargePointStatus, RegistrationStatus

LOG = logging.getLogger("faults")


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Unit(Cp):
    """Just enough charge point to misbehave convincingly."""

    def __init__(self, cp_id, conn, *, firmware="V1.0.6", serial=None):
        super().__init__(cp_id, conn)
        self.firmware = firmware
        self.serial = serial or f"BSC18-2609-{cp_id[-5:]}"
        self.heartbeat_s = 300
        self._beat: asyncio.Task | None = None

    async def boot(self, guns=2):
        r = await self.call(call.BootNotification(
            charge_point_vendor="BESCORE",
            charge_point_model="BSC-S18BCC",
            charge_point_serial_number=self.serial,
            firmware_version=self.firmware,
        ))
        if r.status != RegistrationStatus.accepted:
            raise SystemExit(f"{self.id}: boot was {r.status}")
        self.heartbeat_s = r.interval or 300
        LOG.info("%s booted · firmware %s · heartbeat %ss",
                 self.id, self.firmware, self.heartbeat_s)

        # connector 0 is the unit itself, then each gun
        for c in range(0, guns + 1):
            await self.status(c, ChargePointStatus.available)
        self._beat = asyncio.create_task(self._heartbeats())

    async def _heartbeats(self):
        try:
            while True:
                await asyncio.sleep(self.heartbeat_s)
                await self.call(call.Heartbeat())
                LOG.debug("%s heartbeat", self.id)
        except asyncio.CancelledError:
            pass

    def go_quiet(self):
        """Stop answering, as a unit with no power does. Sends nothing."""
        if self._beat:
            self._beat.cancel()
            self._beat = None

    async def status(self, connector, status, error=ChargePointErrorCode.no_error,
                     info=None, vendor_code=None):
        await self.call(call.StatusNotification(
            connector_id=connector,
            error_code=error,
            status=status,
            timestamp=now(),
            info=info,
            vendor_error_code=vendor_code,
        ))
        LOG.info("%s connector %s → %s%s", self.id, connector,
                 getattr(status, "value", status),
                 "" if error == ChargePointErrorCode.no_error
                 else f" ({getattr(error, 'value', error)})")

    async def start_charge(self, connector, tag, meter):
        a = await self.call(call.Authorize(id_tag=tag))
        LOG.info("%s Authorize %s → %s", self.id, tag, a.id_tag_info["status"])
        r = await self.call(call.StartTransaction(
            connector_id=connector, id_tag=tag, meter_start=meter, timestamp=now(),
        ))
        LOG.info("%s StartTransaction → transaction %s", self.id, r.transaction_id)
        return r.transaction_id

    async def meter(self, connector, tx, *, wh, w, soc=None):
        sampled = [
            {"value": str(wh), "measurand": "Energy.Active.Import.Register",
             "unit": "Wh", "context": "Sample.Periodic"},
            {"value": str(w), "measurand": "Power.Active.Import",
             "unit": "W", "context": "Sample.Periodic"},
        ]
        if soc is not None:
            sampled.append({"value": str(soc), "measurand": "SoC", "unit": "Percent"})
        await self.call(call.MeterValues(
            connector_id=connector, transaction_id=tx,
            meter_value=[{"timestamp": now(), "sampled_value": sampled}],
        ))
        LOG.info("%s meter %s Wh at %s W", self.id, wh, w)


def serve(unit) -> asyncio.Task:
    """Run a charge point's receive loop, treating a closed socket as normal.

    site-outage deliberately yanks the connection, and ocpp's start() raises
    ConnectionClosedOK when that happens. Expected, so it is not an error.
    """
    async def loop():
        with suppress(websockets.exceptions.ConnectionClosed, asyncio.CancelledError):
            await unit.start()
    return asyncio.create_task(loop())


# ════════════════════════════════ the scenarios ════════════════════════════

async def cable_lock(args):
    """F-238. The gun will not latch, so the bay cannot start a charge."""
    async with connect(args, args.cp_id) as u:
        await u.boot()
        await asyncio.sleep(1)
        await u.status(1, ChargePointStatus.faulted,
                       ChargePointErrorCode.connector_lock_failure,
                       info="Lock actuator did not reach the latched position")
        print(f"\n{u.id} connector 1 is Faulted with ConnectorLockFailure.")
        print("Expected: ONE major fault, 'Cable will not lock', the vendor code "
              "kept verbatim, that bay unavailable to drivers and the other "
              "still free.")
        await asyncio.sleep(args.hold)


async def overheat(args):
    """F-240. It ran hot, reduced power, and cleared itself. Minor, not major —
    nobody needs to drive to site for a fault the charger already fixed."""
    async with connect(args, args.cp_id) as u:
        await u.boot()
        tx = await u.start_charge(1, args.tag, 120_000)
        await u.status(1, ChargePointStatus.charging)
        await u.meter(1, tx, wh=120_500, w=180_000, soc=42)
        await asyncio.sleep(2)

        await u.status(1, ChargePointStatus.charging,
                       ChargePointErrorCode.high_temperature,
                       info="Cabinet 61 C, output limited to 60 kW")
        await u.meter(1, tx, wh=121_200, w=60_000, soc=46)
        await asyncio.sleep(3)

        await u.status(1, ChargePointStatus.charging)      # cleared by itself
        await u.meter(1, tx, wh=122_600, w=180_000, soc=52)
        print(f"\n{u.id} ran hot at 61 C, halved its output, then recovered.")
        print("Expected: ONE minor fault that goes to cleared by 'charger', no "
              "alert to anyone, and the charge never interrupted.")
        await asyncio.sleep(args.hold)


async def no_draw(args):
    """F-242. The hard one: the charger says Charging and the meter says zero.
    OCPP has no error code for this, so the control centre must infer it from the
    readings alone."""
    async with connect(args, args.cp_id) as u:
        await u.boot()
        tx = await u.start_charge(1, args.tag, 300_000)
        await u.status(1, ChargePointStatus.charging)

        for _ in range(args.samples):
            await u.meter(1, tx, wh=300_000, w=0, soc=38)   # register never moves
            await asyncio.sleep(args.interval)

        print(f"\n{u.id} reported Charging for {args.samples} samples at 0 W, "
              "register flat at 300,000 Wh.")
        print("Expected: ONE major fault, 'Session not drawing, no readings', "
              "inferred with NO vendor code — and the driver not billed for "
              "energy that was never delivered.")
        await asyncio.sleep(args.hold)


async def site_outage(args):
    """F-241. Two units at one site stop answering within 40 seconds. This is
    the scenario that ends by going silent: a site with no power sends nothing,
    and the only evidence is heartbeats that stop arriving."""
    ids = args.site_units or ["SPR-TEM-U01", "SPR-TEM-U02"]
    units: list = []
    tasks: list = []
    try:
        for cp in ids:
            conn = await websockets.connect(
                f"{args.url.rstrip('/')}/{cp}", subprotocols=["ocpp1.6"],
                open_timeout=args.timeout, ping_interval=None,
            )
            u = Unit(cp, conn)
            tasks.append(serve(u))
            await u.boot()
            units.append((u, conn))
            await asyncio.sleep(0.5)

        LOG.info("both units up; cutting the site in %ss", args.gap)
        await asyncio.sleep(args.gap)

        # the power goes. Nothing is sent — that is the whole point.
        for i, (u, conn) in enumerate(units):
            u.go_quiet()
            await conn.close()
            LOG.info("%s stopped answering", u.id)
            if i == 0:
                await asyncio.sleep(args.stagger)   # 40 s apart in the real cut

        print(f"\n{len(units)} units at one site stopped answering "
              f"{args.stagger}s apart, with no message of any kind.")
        print("Expected: exactly ONE critical fault, 'No answer from the whole "
              "site', naming both bays — not one fault per bay. The console "
              "should say the pattern is a site power cut.")
    finally:
        for t in tasks:
            t.cancel()
        for u, conn in units:
            u.go_quiet()
            with suppress(Exception):
                await conn.close()


async def firmware_behind(args):
    """F-233. It works, but it is below the minimum the estate accepts, so it
    should be flagged at boot rather than discovered during an incident."""
    async with connect(args, args.cp_id, firmware="V1.0.4") as u:
        await u.boot()
        print(f"\n{u.id} booted reporting firmware V1.0.4.")
        print("Expected: ONE minor fault, 'Firmware behind the minimum', raised "
              "from the BootNotification alone — the unit stays live and "
              "chargeable, because it works.")
        await asyncio.sleep(args.hold)


async def ground_fault(args):
    """An earth fault. Unlike the overheat, this one does not clear, and the bay
    must stay locked out until somebody has been to it."""
    async with connect(args, args.cp_id) as u:
        await u.boot()
        await asyncio.sleep(1)
        await u.status(1, ChargePointStatus.faulted,
                       ChargePointErrorCode.ground_failure,
                       info="Residual current 32 mA on CCS2 gun 1")
        await asyncio.sleep(2)
        await u.status(1, ChargePointStatus.unavailable,
                       ChargePointErrorCode.ground_failure)
        print(f"\n{u.id} connector 1 reported GroundFailure and went Unavailable.")
        print("Expected: ONE critical fault that does NOT self-clear, the bay "
              "unavailable to drivers, and no automatic return to service.")
        await asyncio.sleep(args.hold)


SCENARIOS = {
    "cable-lock": cable_lock,
    "overheat": overheat,
    "no-draw": no_draw,
    "site-outage": site_outage,
    "firmware-behind": firmware_behind,
    "ground-fault": ground_fault,
}


class connect:
    """One charge point, connected for the length of a scenario."""

    def __init__(self, args, cp_id, **kw):
        self.url = f"{args.url.rstrip('/')}/{cp_id}"
        self.cp_id, self.kw, self.timeout = cp_id, kw, args.timeout

    async def __aenter__(self):
        self.conn = await websockets.connect(
            self.url, subprotocols=["ocpp1.6"],
            open_timeout=self.timeout, ping_interval=None,
        )
        self.unit = Unit(self.cp_id, self.conn, **self.kw)
        self.task = serve(self.unit)
        return self.unit

    async def __aexit__(self, *exc):
        self.unit.go_quiet()
        self.task.cancel()
        with suppress(Exception):          # close() is idempotent; websockets
            await self.conn.close()        # 17 dropped .closed to test first
        return False


def parse(argv=None):
    p = argparse.ArgumentParser(
        description="Send the faults a BESCORE estate actually produces.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="scenarios:\n  " + "\n  ".join(
            f"{k:<16} {v.__doc__.splitlines()[0]}" for k, v in SCENARIOS.items()),
    )
    p.add_argument("--url", default="ws://127.0.0.1:9000/1.6",
                   help="central system WebSocket, without the charge point id")
    p.add_argument("--scenario", choices=sorted(SCENARIOS), help="which fault")
    p.add_argument("--list", action="store_true", help="list the scenarios and exit")
    p.add_argument("--cp-id", default="SPR-ACC-U03", help="the unit to misbehave")
    p.add_argument("--tag", default="SPRD0001", help="driver tag where one charges")
    p.add_argument("--site-units", nargs="*", help="site-outage: the units to cut")
    p.add_argument("--gap", type=float, default=3,
                   help="site-outage: seconds up before the cut")
    p.add_argument("--stagger", type=float, default=4,
                   help="site-outage: seconds between the two units dropping "
                        "(40 in the real incident)")
    p.add_argument("--samples", type=int, default=4, help="no-draw: how many 0 W reads")
    p.add_argument("--interval", type=float, default=2, help="no-draw: seconds between")
    p.add_argument("--hold", type=float, default=3,
                   help="seconds to stay connected after the fault")
    p.add_argument("--timeout", type=float, default=15)
    p.add_argument("-v", "--verbose", action="store_true")
    return p.parse_args(argv)


async def main(argv=None) -> int:
    args = parse(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s  %(message)s", datefmt="%H:%M:%S",
    )
    logging.getLogger("ocpp").setLevel(logging.WARNING)
    logging.getLogger("websockets").setLevel(logging.WARNING)

    if args.list or not args.scenario:
        print("scenarios:")
        for k, v in SCENARIOS.items():
            print(f"  {k:<16} {v.__doc__.splitlines()[0]}")
        return 0 if args.list else 2

    try:
        await SCENARIOS[args.scenario](args)
    except OSError as e:
        print(f"could not reach {args.url}: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
