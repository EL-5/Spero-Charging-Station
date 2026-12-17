#!/usr/bin/env python3
"""
charge_point.py — an OCPP 1.6J charge point that behaves like a BESCORE unit.

It impersonates a BSC-S18BCC: vendor BESCORE, firmware V1.0.6, two CCS2
connectors numbered 1 and 2 sharing one power pool, 250 A continuous and
150–1000 V. Those are the real figures off the datasheet and the Open Charge
Alliance certificate; nothing here is invented, and nothing here is a BESCORE
behaviour we have been told about — the sequencing is OCPP 1.6J's, so this
simulator is a stand-in for the firmware, not a model of it.

It performs the twelve-step script from the backend build plan:

   1  BootNotification                     vendor, model, serial, firmware
   2  StatusNotification                   connector 0, then every gun: Available
   3  Heartbeat                            at the interval the boot reply gave
   4  RemoteStartTransaction (inbound)      answered Accepted
   5  StatusNotification                   connector N: Preparing
   6  Authorize                            the driver's tag
   7  StartTransaction                      connector, tag, meterStart, timestamp
   8  StatusNotification                   connector N: Charging
   9  MeterValues every N seconds           Energy.Active.Import.Register (Wh),
                                            Power.Active.Import (W), SoC (Percent)
  10  RemoteStopTransaction (inbound)       answered Accepted
  11  StopTransaction                       meterStop, timestamp, reason Remote
  12  StatusNotification                   connector N: Finishing, then Available

The car is a 400 V pack taking 250 A — about 100 kW — and the meter register
stops at exactly the target, 24,800 Wh by default, so the seeded Standard
tariff (GHS 5.50/kWh + GHS 2.00) bills exactly GHS 138.40.

Run against the local mock central system:
    python3 charge_point.py --url ws://127.0.0.1:9000/1.6 --cp-id SPR-ACC-U03

Against SteVe on the staging box (phase 4):
    python3 charge_point.py --url ws://10.0.0.5:8180/steve/websocket/CentralSystemService
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import ssl
import sys
from datetime import datetime, timezone

import websockets

from ocpp.routing import after, on
from ocpp.v16 import ChargePoint as Cp
from ocpp.v16 import call, call_result
from ocpp.v16.enums import (
    Action,
    AuthorizationStatus,
    ChargePointErrorCode,
    ChargePointStatus,
    Measurand,
    ReadingContext,
    Reason,
    RegistrationStatus,
    RemoteStartStopStatus,
    UnitOfMeasure,
)

logging.basicConfig(level=logging.INFO, format="%(message)s")
LOG = logging.getLogger("cp")

# ── the hardware, as confirmed on 17/12/2026 ────────────────────────────────
VENDOR = "BESCORE"
MODEL = "BSC-S18BCC"          # 180 kW; the 240 kW sibling is BSC-S24BCC
FIRMWARE = "V1.0.6"           # the OCA-certified build, 9 Jan 2026
CONNECTORS = 2                # two CCS2 guns, numbered 1 and 2, one power pool
RATED_A = 250                 # continuous per gun; 400 A boost
V_MIN, V_MAX = 150, 1000      # DC output window


def now() -> str:
    """OCPP 1.6 wants RFC3339 UTC with a Z."""
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def ts() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S")


class BescoreChargePoint(Cp):
    def __init__(self, cp_id, connection, args):
        super().__init__(cp_id, connection)
        self.a = args
        self.serial = args.serial
        self.heartbeat_s = 300
        self.tx_id: int | None = None
        self.connector: int | None = None
        self.id_tag: str | None = None
        self.meter_start_wh = args.meter_start
        self.meter_wh = float(args.meter_start)
        self.target_wh = int(round(args.target_kwh * 1000))
        self.soc = float(args.soc_start)
        self.charging = False
        self.tx_stopped_remotely = False
        self.step = 0
        self.finished = asyncio.Event()
        # Whether the register has already been reported to the central system
        # at or past the target. Used only for the console line.
        self._announced_target = False

    # ── frame logging, both directions ──────────────────────────────────────
    async def route_message(self, raw_msg):
        LOG.info("%s  cp ← %s", ts(), raw_msg)
        return await super().route_message(raw_msg)

    async def _send(self, message):
        LOG.info("%s  cp → %s", ts(), message)
        return await super()._send(message)

    def mark(self, n: int, text: str) -> None:
        self.step = n
        LOG.info("      [step %-2d] %s", n, text)

    # ═══════════════════════ outbound: steps 1, 2, 3 ════════════════════════

    async def boot(self) -> None:
        r = await self.call(
            call.BootNotification(
                charge_point_vendor=VENDOR,
                charge_point_model=MODEL,
                charge_point_serial_number=self.serial,
                firmware_version=FIRMWARE,
                meter_type="DC",
            )
        )
        self.mark(1, f"BootNotification → {r.status}, heartbeat {r.interval}s")
        if r.status != RegistrationStatus.accepted:
            # Pending is legitimate while a unit is in 'draft' (BUILD-PLAN §3.1).
            # Rejected is fatal: nothing else may be sent.
            if r.status == RegistrationStatus.rejected:
                raise SystemExit("central system rejected the BootNotification")
            LOG.warning("      boot is %s — retrying in %ss", r.status, r.interval)
            await asyncio.sleep(r.interval)
            return await self.boot()
        self.heartbeat_s = r.interval or 300

    async def announce_available(self) -> None:
        # Connector 0 is the unit itself; 1..N are the guns. A real BESCORE
        # cabinet reports all of them after boot.
        for cid in [0] + list(range(1, CONNECTORS + 1)):
            await self.status(cid, ChargePointStatus.available)
        self.mark(2, f"StatusNotification: connector 0 and guns 1..{CONNECTORS} Available")

    async def status(self, connector_id: int, status: str) -> None:
        await self.call(
            call.StatusNotification(
                connector_id=connector_id,
                error_code=ChargePointErrorCode.no_error,
                status=status,
                timestamp=now(),
            )
        )

    async def heartbeat_loop(self) -> None:
        # The real interval is 300 s. On the bench --heartbeat shortens it so a
        # developer sees step 3 happen rather than taking it on trust.
        interval = self.a.heartbeat or self.heartbeat_s
        beats = 0
        while True:
            await asyncio.sleep(interval)
            r = await self.call(call.Heartbeat())
            beats += 1
            if beats == 1:
                self.mark(3, f"Heartbeat → central system time {r.current_time}")

    # ═══════════════════ inbound: steps 4 and 10 ════════════════════════════

    @on(Action.remote_start_transaction)
    def on_remote_start(self, id_tag, connector_id=None, **kwargs):
        # Answer first, charge second: the sequence below runs in the @after
        # hook so the CALLRESULT is on the wire before Preparing is sent.
        if self.charging:
            LOG.warning("      already charging — RemoteStartTransaction Rejected")
            return call_result.RemoteStartTransaction(
                status=RemoteStartStopStatus.rejected
            )
        return call_result.RemoteStartTransaction(
            status=RemoteStartStopStatus.accepted
        )

    @after(Action.remote_start_transaction)
    async def after_remote_start(self, id_tag, connector_id=None, **kwargs):
        if self.charging:
            return
        self.mark(4, f"RemoteStartTransaction accepted: connector "
                     f"{connector_id or self.a.connector}, tag {id_tag}")
        await self.run_charge(connector_id or self.a.connector, id_tag)

    @on(Action.remote_stop_transaction)
    def on_remote_stop(self, transaction_id, **kwargs):
        ok = self.charging and transaction_id == self.tx_id
        if not ok:
            LOG.warning("      RemoteStopTransaction for %s — not our open "
                        "transaction (%s) — Rejected", transaction_id, self.tx_id)
        return call_result.RemoteStopTransaction(
            status=RemoteStartStopStatus.accepted if ok
            else RemoteStartStopStatus.rejected
        )

    @after(Action.remote_stop_transaction)
    async def after_remote_stop(self, transaction_id, **kwargs):
        if self.charging and transaction_id == self.tx_id:
            self.mark(10, f"RemoteStopTransaction accepted for transaction {transaction_id}")
            self.tx_stopped_remotely = True
            self.charging = False   # the meter loop sees this and stops

    # Harmless but worth answering: a central system that asks for the time
    # again (the console's 'Ask the charger for the time' button, §3.5).
    @on(Action.trigger_message)
    def on_trigger(self, requested_message, connector_id=None, **kwargs):
        return call_result.TriggerMessage(status="Accepted")

    @after(Action.trigger_message)
    async def after_trigger(self, requested_message, connector_id=None, **kwargs):
        if requested_message == "BootNotification":
            await self.boot()
        elif requested_message == "Heartbeat":
            await self.call(call.Heartbeat())
        elif requested_message == "StatusNotification":
            await self.status(connector_id or 1,
                              ChargePointStatus.charging if self.charging
                              else ChargePointStatus.available)

    # ═════════════ steps 5 to 12: one charge, start to receipt ══════════════

    async def run_charge(self, connector_id: int, id_tag: str) -> None:
        self.connector = connector_id
        self.id_tag = id_tag

        # ── 5 · Preparing ───────────────────────────────────────────────────
        await self.status(connector_id, ChargePointStatus.preparing)
        self.mark(5, f"connector {connector_id} Preparing")

        # ── 6 · Authorize ───────────────────────────────────────────────────
        auth = await self.call(call.Authorize(id_tag=id_tag))
        status = auth.id_tag_info["status"]
        self.mark(6, f"Authorize({id_tag}) → {status}")
        if status != AuthorizationStatus.accepted:
            # The first break-it case: an unknown tag must not start a charge.
            LOG.error("      tag %s is %s — no charge. Back to Available.", id_tag, status)
            await self.status(connector_id, ChargePointStatus.available)
            self.finished.set()
            return

        # ── 7 · StartTransaction ────────────────────────────────────────────
        start = await self.call(
            call.StartTransaction(
                connector_id=connector_id,
                id_tag=id_tag,
                meter_start=int(self.meter_wh),
                timestamp=now(),
            )
        )
        if start.id_tag_info["status"] != AuthorizationStatus.accepted:
            LOG.error("      StartTransaction refused: %s", start.id_tag_info)
            await self.status(connector_id, ChargePointStatus.available)
            self.finished.set()
            return
        self.tx_id = start.transaction_id
        self.meter_start_wh = int(self.meter_wh)
        self.mark(7, f"StartTransaction → transactionId {self.tx_id}, "
                     f"meterStart {self.meter_start_wh} Wh")

        # Second break-it case support: send it again on purpose.
        if self.a.double_start:
            LOG.warning("      --double-start: sending StartTransaction a second time")
            again = await self.call(
                call.StartTransaction(
                    connector_id=connector_id,
                    id_tag=id_tag,
                    meter_start=int(self.meter_wh),
                    timestamp=now(),
                )
            )
            same = again.transaction_id == self.tx_id
            LOG.warning("      second StartTransaction returned transactionId %s — %s",
                        again.transaction_id,
                        "SAME transaction, one session" if same
                        else "A SECOND TRANSACTION: the central system opened two")

        # ── 8 · Charging ────────────────────────────────────────────────────
        self.charging = True
        await self.status(connector_id, ChargePointStatus.charging)
        self.mark(8, f"connector {connector_id} Charging")

        # ── 9 · MeterValues ─────────────────────────────────────────────────
        await self.meter_loop()

        # ── 11 · StopTransaction ────────────────────────────────────────────
        await self.stop_transaction(Reason.remote if self.tx_stopped_remotely
                                    else Reason.local)

        # ── 12 · Finishing, then Available ──────────────────────────────────
        await self.status(connector_id, ChargePointStatus.finishing)
        await asyncio.sleep(1)
        await self.status(connector_id, ChargePointStatus.available)
        self.mark(12, f"connector {connector_id} Finishing → Available. Bay free.")
        self.finished.set()

    async def meter_loop(self) -> None:
        """
        A 400 V car at 250 A is 100 kW. Energy is the integral of that over the
        sample interval, and the register is capped at the target so the closing
        reading is exact rather than one interval's worth too high.
        """
        power_w = self.a.voltage * self.a.current
        pack_wh = self.a.pack_kwh * 1000
        samples = 0
        while self.charging:
            await asyncio.sleep(self.a.meter_interval)
            delivered = self.meter_wh - self.meter_start_wh
            remaining = self.target_wh - delivered
            if remaining <= 0:
                step_wh = 0.0
                live_power = 0
            else:
                step_wh = min(power_w * self.a.meter_interval / 3600.0, remaining)
                live_power = int(power_w)
            self.meter_wh += step_wh
            self.soc = min(100.0, self.soc + step_wh / pack_wh * 100.0)
            samples += 1
            await self.send_meter_values(int(round(self.meter_wh)), live_power)
            if samples == 2:
                self.mark(9, "MeterValues: two samples delivered, energy rising")
            if not self._announced_target and \
                    self.meter_wh - self.meter_start_wh >= self.target_wh:
                self._announced_target = True
                LOG.info("      register reached the target: %s Wh delivered "
                         "(%.1f kWh) — waiting for the Stop",
                         int(self.meter_wh) - self.meter_start_wh,
                         (self.meter_wh - self.meter_start_wh) / 1000)
                if self.a.stop_self:
                    # Used when no central system will press Stop, e.g. a
                    # conformance run against a CSMS that only listens.
                    self.charging = False
            # A charger that is told to stop sets charging False; the loop ends.

    async def send_meter_values(self, energy_wh: int, power_w: int) -> None:
        await self.call(
            call.MeterValues(
                connector_id=self.connector,
                transaction_id=self.tx_id,
                meter_value=[
                    {
                        "timestamp": now(),
                        "sampledValue": [
                            {
                                "value": str(energy_wh),
                                "context": ReadingContext.sample_periodic,
                                "measurand": Measurand.energy_active_import_register,
                                "location": "Outlet",
                                "unit": UnitOfMeasure.wh,
                            },
                            {
                                "value": str(power_w),
                                "context": ReadingContext.sample_periodic,
                                "measurand": Measurand.power_active_import,
                                "location": "Outlet",
                                "unit": UnitOfMeasure.w,
                            },
                            {
                                "value": str(int(round(self.soc))),
                                "context": ReadingContext.sample_periodic,
                                "measurand": Measurand.soc,
                                "location": "EV",
                                "unit": UnitOfMeasure.percent,
                            },
                        ],
                    }
                ],
            )
        )

    async def stop_transaction(self, reason: str) -> None:
        meter_stop = self.meter_start_wh + self.target_wh \
            if self.meter_wh - self.meter_start_wh >= self.target_wh \
            else int(round(self.meter_wh))
        self.meter_wh = float(meter_stop)
        r = await self.call(
            call.StopTransaction(
                transaction_id=self.tx_id,
                meter_stop=meter_stop,
                timestamp=now(),
                reason=reason,
                id_tag=self.id_tag,
            )
        )
        wh = meter_stop - self.meter_start_wh
        self.mark(11, f"StopTransaction: meterStop {meter_stop} Wh, "
                      f"{wh} Wh delivered = {wh / 1000:.1f} kWh, reason {reason}, "
                      f"idTagInfo {r.id_tag_info['status']}")
        LOG.info("      at GHS 5.50/kWh + GHS 2.00 that is GHS %.2f",
                 round(wh / 1000 * 5.50 + 2.00, 2))
        self.charging = False


def build_ssl(args) -> ssl.SSLContext | None:
    """
    Client TLS for a wss:// central system (security profile 2).

    The BESCORE firmware V1.0.6 is certified for RSA key exchange ONLY:
        TLS_RSA_WITH_AES_128_GCM_SHA256   (OpenSSL: AES128-GCM-SHA256)
        TLS_RSA_WITH_AES_256_GCM_SHA384   (OpenSSL: AES256-GCM-SHA384)
    Neither suite offers forward secrecy and neither exists in TLS 1.3, so this
    client pins TLS 1.2 and names the two suites explicitly — exactly what the
    real unit will offer, so the server side is tested against the real thing
    and not against a modern default the charger cannot speak.
    """
    if not args.url.startswith("wss://"):
        return None
    ctx = ssl.create_default_context()
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.maximum_version = ssl.TLSVersion.TLSv1_2
    ctx.set_ciphers("AES128-GCM-SHA256:AES256-GCM-SHA384")
    if args.insecure:
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
    return ctx


async def run(args) -> int:
    url = f"{args.url.rstrip('/')}/{args.cp_id}"
    LOG.info("%s  connecting to %s as %s (%s %s, firmware %s)",
             ts(), url, args.cp_id, VENDOR, MODEL, FIRMWARE)
    async with websockets.connect(
        url,
        subprotocols=["ocpp1.6"],
        ssl=build_ssl(args),
        ping_interval=None,          # OCPP has its own Heartbeat
    ) as ws:
        cp = BescoreChargePoint(args.cp_id, ws, args)
        reader = asyncio.ensure_future(cp.start())
        try:
            await cp.boot()
            await cp.announce_available()
            hb = asyncio.ensure_future(cp.heartbeat_loop())
            if args.self_start:
                # No central system will press Start (SteVe's operator has not
                # clicked yet, or we are testing without one): press it here.
                await asyncio.sleep(args.start_after)
                await cp.run_charge(args.connector, args.tag)
            await asyncio.wait_for(cp.finished.wait(), timeout=args.timeout)
            LOG.info("%s  script complete at step %s", ts(), cp.step)
            await asyncio.sleep(0.5)
            hb.cancel()
            return 0 if cp.step == 12 else 1
        except asyncio.TimeoutError:
            LOG.error("timed out at step %s after %ss", cp.step, args.timeout)
            return 2
        finally:
            reader.cancel()


def parse(argv=None):
    p = argparse.ArgumentParser(
        description="BESCORE BSC-S18BCC charge point simulator, OCPP 1.6J")
    p.add_argument("--url", default="ws://127.0.0.1:9000/1.6",
                   help="central system URL; the charge point id is appended")
    p.add_argument("--cp-id", default="SPR-ACC-U03",
                   help="OCPP identity, e.g. SPR-ACC-U03 (chargers.ocpp_identity)")
    p.add_argument("--connector", type=int, default=1, choices=range(1, CONNECTORS + 1),
                   help="which gun: 1 or 2")
    p.add_argument("--tag", default="SPRD0001",
                   help="the driver's OCPP tag (drivers.ocpp_id_tag)")
    p.add_argument("--meter-interval", type=float, default=10.0,
                   help="seconds between MeterValues; the units default to 60")
    p.add_argument("--target-kwh", type=float, default=24.8,
                   help="energy to deliver, then wait for the Stop")
    p.add_argument("--serial", default="BSC18-2609-00131",
                   help="serial plate, matched against chargers.serial_plate")
    p.add_argument("--meter-start", type=int, default=1006400,
                   help="the register before this charge, in Wh")
    p.add_argument("--voltage", type=int, default=400, help="pack voltage")
    p.add_argument("--current", type=int, default=RATED_A,
                   help=f"charging current; the unit does {RATED_A} A continuous")
    p.add_argument("--pack-kwh", type=float, default=60.5,
                   help="battery size, for the SoC measurand (BYD Atto 3)")
    p.add_argument("--soc-start", type=int, default=31)
    p.add_argument("--heartbeat", type=float, default=0,
                   help="override the boot reply's interval, for the bench")
    p.add_argument("--timeout", type=float, default=300,
                   help="give up on the script after this many seconds")
    p.add_argument("--self-start", action="store_true",
                   help="press Start locally instead of waiting for RemoteStart")
    p.add_argument("--stop-self", action="store_true",
                   help="send StopTransaction at the target without a RemoteStop")
    p.add_argument("--start-after", type=float, default=3.0,
                   help="with --self-start, seconds to wait after boot")
    p.add_argument("--double-start", action="store_true",
                   help="break-it case: send StartTransaction twice")
    p.add_argument("--insecure", action="store_true",
                   help="wss:// without verifying the server certificate")
    return p.parse_args(argv)


if __name__ == "__main__":
    try:
        sys.exit(asyncio.run(run(parse())))
    except KeyboardInterrupt:
        sys.exit(130)
