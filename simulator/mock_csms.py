#!/usr/bin/env python3
"""
mock_csms.py — a minimal OCPP 1.6J central system for the SPERO Charge bench.

Why it exists
-------------
Phase 4 of the build plan puts SteVe on a cloud server. Docker does not run in
this sandbox, and SteVe needs MariaDB and a JVM, so there is nothing to run the
simulator against locally. This file is that missing half: just enough central
system to answer the seven messages a BESCORE unit sends on day one, to push
RemoteStartTransaction and RemoteStopTransaction back down the socket, and to
print every frame in both directions so a developer can read the conversation.

It is a TEST DOUBLE. It keeps its state in memory, it writes nothing to
Postgres, and it must never be exposed to a real charger. SteVe (phase 4) and
later the Node gateway (BUILD-PLAN §3) are the real article; this proves the
simulator and the message script before either exists.

Inbound (answered here — the seven of the test script):
    BootNotification  Heartbeat  StatusNotification  Authorize
    StartTransaction  MeterValues  StopTransaction
Plus DataTransfer, answered UnknownVendorId exactly as BUILD-PLAN §3.1 requires,
so an unexpected vendor extension is logged rather than fatal.

Outbound (sent from here):
    RemoteStartTransaction  RemoteStopTransaction

Run:
    python3 mock_csms.py --port 9000 --auto
    python3 mock_csms.py --port 9000              # manual, drive it on :9900

Control port (line protocol, for the faults script and for a human):
    start <cpId> <connectorId> <idTag>
    stop  <cpId> <transactionId>
    list
    anomalies
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import ssl
import sys
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import websockets
from websockets.asyncio.server import serve

from ocpp.routing import on
from ocpp.v16 import ChargePoint as Cp
from ocpp.v16 import call, call_result
from ocpp.v16.enums import (
    Action,
    AuthorizationStatus,
    ChargePointStatus,
    DataTransferStatus,
    RegistrationStatus,
    RemoteStartStopStatus,
)

logging.basicConfig(level=logging.INFO, format="%(message)s")
LOG = logging.getLogger("csms")

# OCPP 1.6 requires UTC with a 'Z'; a charger that gets a local-time string
# back will often reject the BootNotification response outright.
def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def ts() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S")


# ───────────────────────────── in-memory state ──────────────────────────────


@dataclass
class Transaction:
    transaction_id: int
    charge_point_id: str
    connector_id: int
    id_tag: str
    meter_start: int
    started_at: str
    meter_last: int = 0
    open: bool = True
    samples: int = 0


@dataclass
class Store:
    """Everything SteVe would keep in MariaDB, kept in a dict instead."""

    known_tags: set[str] = field(default_factory=set)
    next_tx: int = 1
    transactions: dict[int, Transaction] = field(default_factory=dict)
    connector_state: dict[tuple[str, int], str] = field(default_factory=dict)
    last_heartbeat: dict[str, str] = field(default_factory=dict)
    boots: dict[str, dict[str, Any]] = field(default_factory=dict)
    # Things a person has to look at. The build plan is explicit that a
    # StopTransaction for a transaction nobody started is flagged, not dropped.
    anomalies: list[str] = field(default_factory=list)

    def allocate_tx(self) -> int:
        tx = self.next_tx
        self.next_tx += 1
        return tx

    def flag(self, text: str) -> None:
        self.anomalies.append(f"{now()}  {text}")
        LOG.warning("  !! FLAGGED FOR A PERSON: %s", text)


STORE = Store()
SESSIONS: dict[str, "CentralSystem"] = {}
ARGS: argparse.Namespace


# ─────────────────────────────── the handler ────────────────────────────────


class CentralSystem(Cp):
    """One connected charge point, from the central system's side."""

    # Frame logging. The ocpp library only logs at DEBUG and only the raw line;
    # printing both directions with the charge point id is what makes this
    # readable on a bench.
    async def route_message(self, raw_msg):
        LOG.info("%s  %s ← %s", ts(), self.id, _pretty(raw_msg))
        return await super().route_message(raw_msg)

    async def _send(self, message):
        LOG.info("%s  %s → %s", ts(), self.id, _pretty(message))
        return await super()._send(message)

    # ── 1 · BootNotification ────────────────────────────────────────────────
    @on(Action.boot_notification)
    def on_boot(self, charge_point_vendor, charge_point_model, **kwargs):
        STORE.boots[self.id] = {
            "vendor": charge_point_vendor,
            "model": charge_point_model,
            "serial": kwargs.get("charge_point_serial_number"),
            "firmware": kwargs.get("firmware_version"),
            "at": now(),
        }
        LOG.info(
            "      boot: %s %s serial=%s firmware=%s",
            charge_point_vendor,
            charge_point_model,
            kwargs.get("charge_point_serial_number"),
            kwargs.get("firmware_version"),
        )
        # Accepted, never Rejected, for a unit we are commissioning (§3.1).
        return call_result.BootNotification(
            current_time=now(),
            interval=ARGS.heartbeat,
            status=RegistrationStatus.accepted,
        )

    # ── 3 · Heartbeat ───────────────────────────────────────────────────────
    @on(Action.heartbeat)
    def on_heartbeat(self, **kwargs):
        STORE.last_heartbeat[self.id] = now()
        return call_result.Heartbeat(current_time=now())

    # ── 2, 5, 8, 12 · StatusNotification ────────────────────────────────────
    @on(Action.status_notification)
    def on_status(self, connector_id, error_code, status, **kwargs):
        STORE.connector_state[(self.id, connector_id)] = status
        if error_code and error_code != "NoError":
            STORE.flag(f"{self.id} connector {connector_id} reports {error_code}")
        # Auto mode: the moment the target connector says Available after boot,
        # arm the RemoteStartTransaction. A real console does this when a driver
        # presses Start in the app; here a timer stands in for the driver.
        if (
            ARGS.auto
            and connector_id == ARGS.connector
            and status == ChargePointStatus.available
            and self.id not in _armed
        ):
            _armed.add(self.id)
            asyncio.ensure_future(_auto_start(self))
        return call_result.StatusNotification()

    # ── 6 · Authorize ───────────────────────────────────────────────────────
    @on(Action.authorize)
    def on_authorize(self, id_tag, **kwargs):
        ok = id_tag in STORE.known_tags
        if not ok:
            STORE.flag(f"{self.id} offered unknown tag {id_tag} — refused")
        return call_result.Authorize(
            id_tag_info={
                "status": AuthorizationStatus.accepted
                if ok
                else AuthorizationStatus.invalid
            }
        )

    # ── 7 · StartTransaction ────────────────────────────────────────────────
    @on(Action.start_transaction)
    def on_start_transaction(self, connector_id, id_tag, meter_start, timestamp, **kw):
        if id_tag not in STORE.known_tags:
            STORE.flag(f"{self.id} StartTransaction with unknown tag {id_tag}")
            return call_result.StartTransaction(
                transaction_id=0,
                id_tag_info={"status": AuthorizationStatus.invalid},
            )

        # Idempotency, BUILD-PLAN §3.4 step 3: a second StartTransaction on a
        # connector that already has one open, with the same tag and a meter
        # reading within 100 Wh, is the SAME transaction replayed — return the
        # same transactionId rather than opening a second session.
        for t in STORE.transactions.values():
            if (
                t.open
                and t.charge_point_id == self.id
                and t.connector_id == connector_id
            ):
                if t.id_tag == id_tag and abs(t.meter_start - meter_start) <= 100:
                    LOG.warning(
                        "      duplicate StartTransaction on connector %s — "
                        "replaying transactionId %s (one session, not two)",
                        connector_id,
                        t.transaction_id,
                    )
                    return call_result.StartTransaction(
                        transaction_id=t.transaction_id,
                        id_tag_info={"status": AuthorizationStatus.accepted},
                    )
                STORE.flag(
                    f"{self.id} connector {connector_id} already has transaction "
                    f"{t.transaction_id} open with a different tag or meter — "
                    f"the old one would be closed as superseded"
                )

        tx = STORE.allocate_tx()
        STORE.transactions[tx] = Transaction(
            transaction_id=tx,
            charge_point_id=self.id,
            connector_id=connector_id,
            id_tag=id_tag,
            meter_start=meter_start,
            started_at=timestamp,
            meter_last=meter_start,
        )
        LOG.info("      transaction %s opened at %s Wh", tx, meter_start)
        return call_result.StartTransaction(
            transaction_id=tx,
            id_tag_info={"status": AuthorizationStatus.accepted},
        )

    # ── 9 · MeterValues ─────────────────────────────────────────────────────
    @on(Action.meter_values)
    def on_meter_values(self, connector_id, meter_value, **kwargs):
        tx_id = kwargs.get("transaction_id")
        reading: dict[str, Any] = {}
        for mv in meter_value:
            for sv in mv.get("sampled_value", mv.get("sampledValue", [])):
                measurand = sv.get("measurand", "Energy.Active.Import.Register")
                reading[measurand] = (sv.get("value"), sv.get("unit"))
        LOG.info(
            "      meter tx=%s %s",
            tx_id,
            " ".join(f"{k}={v[0]}{v[1] or ''}" for k, v in reading.items()),
        )

        t = STORE.transactions.get(tx_id) if tx_id else None
        if t:
            t.samples += 1
            energy = reading.get("Energy.Active.Import.Register")
            if energy:
                t.meter_last = int(float(energy[0]))
                # Auto mode: the console presses Stop when the car has taken
                # what it came for. Here the target kWh stands in for the driver.
                if (
                    ARGS.auto
                    and t.open
                    and t.meter_last - t.meter_start >= ARGS.stop_at_wh
                ):
                    # guard: one RemoteStopTransaction per transaction
                    if t.transaction_id not in _stopping:
                        _stopping.add(t.transaction_id)
                        asyncio.ensure_future(_auto_stop(self, t.transaction_id))
        elif tx_id:
            STORE.flag(f"{self.id} sent MeterValues for unknown transaction {tx_id}")
        return call_result.MeterValues()

    # ── 11 · StopTransaction ────────────────────────────────────────────────
    @on(Action.stop_transaction)
    def on_stop_transaction(self, meter_stop, timestamp, transaction_id, **kwargs):
        t = STORE.transactions.get(transaction_id)
        if t is None:
            # The fourth break-it case. OCPP gives us no way to refuse this and
            # refusing would lose the energy anyway, so it is accepted on the
            # wire and raised for a person — a 'reconstructed' session in the
            # real gateway (BUILD-PLAN §3.4).
            STORE.flag(
                f"{self.id} StopTransaction for transaction {transaction_id}, "
                f"which nobody started — meterStop {meter_stop} Wh, reason "
                f"{kwargs.get('reason')}. Accepted on the wire, raised as a "
                f"reconstructed session for a human to price."
            )
            return call_result.StopTransaction(
                id_tag_info={"status": AuthorizationStatus.accepted}
            )

        if not t.open:
            LOG.warning(
                "      transaction %s was already closed — Accepted, no second bill",
                transaction_id,
            )
            return call_result.StopTransaction(
                id_tag_info={"status": AuthorizationStatus.accepted}
            )

        t.open = False
        t.meter_last = meter_stop
        wh = meter_stop - t.meter_start
        # The tariff is seeded as GHS 5.50/kWh + GHS 2.00 per session. Printed
        # here only so the bench can read the figure; the real money is computed
        # by compute_session_charges() in Postgres and nowhere else.
        total = round(wh / 1000 * 5.50 + 2.00, 2)
        LOG.info(
            "      transaction %s closed: %s Wh = %.1f kWh, reason %s  →  GHS %.2f",
            transaction_id,
            wh,
            wh / 1000,
            kwargs.get("reason"),
            total,
        )
        return call_result.StopTransaction(
            id_tag_info={"status": AuthorizationStatus.accepted}
        )

    # ── DataTransfer, §3.1: log it, refuse the vendor id ─────────────────────
    @on(Action.data_transfer)
    def on_data_transfer(self, vendor_id, **kwargs):
        STORE.flag(f"{self.id} DataTransfer from vendor {vendor_id} — not implemented")
        return call_result.DataTransfer(status=DataTransferStatus.unknown_vendor_id)

    # ── outbound ────────────────────────────────────────────────────────────
    async def remote_start(self, connector_id: int, id_tag: str):
        return await self.call(
            call.RemoteStartTransaction(id_tag=id_tag, connector_id=connector_id)
        )

    async def remote_stop(self, transaction_id: int):
        return await self.call(call.RemoteStopTransaction(transaction_id=transaction_id))


_armed: set[str] = set()
_stopping: set[int] = set()


def _pretty(raw: str | bytes) -> str:
    try:
        return json.dumps(json.loads(raw), separators=(",", ":"))
    except Exception:
        return str(raw)


# ───────────────────────────── the auto pilot ───────────────────────────────


async def _auto_start(cp: CentralSystem) -> None:
    await asyncio.sleep(ARGS.start_after)
    LOG.info("%s  --- pressing Start for %s connector %s ---", ts(), cp.id, ARGS.connector)
    r = await cp.remote_start(ARGS.connector, ARGS.tag)
    if r.status != RemoteStartStopStatus.accepted:
        LOG.error("      RemoteStartTransaction was %s", r.status)


async def _auto_stop(cp: CentralSystem, transaction_id: int) -> None:
    LOG.info("%s  --- pressing Stop for transaction %s ---", ts(), transaction_id)
    r = await cp.remote_stop(transaction_id)
    if r.status != RemoteStartStopStatus.accepted:
        LOG.error("      RemoteStopTransaction was %s", r.status)


# ───────────────────────────── socket plumbing ──────────────────────────────


async def on_connect(websocket) -> None:
    path = getattr(websocket, "path", None) or websocket.request.path
    cp_id = path.strip("/").split("/")[-1] or "unknown"

    requested = websocket.request.headers.get("Sec-WebSocket-Protocol", "")
    if "ocpp1.6" not in requested:
        LOG.warning("%s  %s connected without the ocpp1.6 subprotocol (%r)",
                    ts(), cp_id, requested)

    LOG.info("%s  ++ %s connected on %s", ts(), cp_id, path)
    cp = CentralSystem(cp_id, websocket)
    SESSIONS[cp_id] = cp
    try:
        await cp.start()
    except websockets.exceptions.ConnectionClosed:
        LOG.info("%s  -- %s disconnected", ts(), cp_id)
    finally:
        SESSIONS.pop(cp_id, None)
        _armed.discard(cp_id)


async def control_server(port: int) -> None:
    async def handle(reader, writer):
        while True:
            line = await reader.readline()
            if not line:
                break
            parts = line.decode().split()
            if not parts:
                continue
            verb, rest = parts[0].lower(), parts[1:]
            out = "ok\n"
            try:
                if verb == "start":
                    cp = SESSIONS[rest[0]]
                    r = await cp.remote_start(int(rest[1]), rest[2])
                    out = f"RemoteStartTransaction {r.status}\n"
                elif verb == "stop":
                    cp = SESSIONS[rest[0]]
                    r = await cp.remote_stop(int(rest[1]))
                    out = f"RemoteStopTransaction {r.status}\n"
                elif verb == "list":
                    out = (
                        "connected: " + ", ".join(SESSIONS) + "\n"
                        + "transactions: "
                        + ", ".join(
                            f"{t.transaction_id}({'open' if t.open else 'closed'},"
                            f"{t.meter_last - t.meter_start}Wh)"
                            for t in STORE.transactions.values()
                        )
                        + "\n"
                    )
                elif verb == "anomalies":
                    out = ("\n".join(STORE.anomalies) or "none") + "\n"
                elif verb == "quit":
                    writer.close()
                    return
                else:
                    out = f"unknown command {verb}\n"
            except Exception as e:  # a bench tool; the error is the answer
                out = f"error: {e}\n"
            writer.write(out.encode())
            await writer.drain()

    srv = await asyncio.start_server(handle, "127.0.0.1", port)
    LOG.info("control port on 127.0.0.1:%s", port)
    async with srv:
        await srv.serve_forever()


def build_ssl(cert: str, key: str) -> ssl.SSLContext:
    """
    TLS for the bench only — the production terminator is nginx in front of the
    gateway (BUILD-PLAN §3.2, security profile 2).

    BESCORE's OCA certificate (firmware V1.0.6) lists RSA key exchange ONLY:
        TLS_RSA_WITH_AES_128_GCM_SHA256
        TLS_RSA_WITH_AES_256_GCM_SHA384
    Both are TLS 1.2 suites with no forward secrecy. OpenSSL 3 ships with
    these OFF by default and TLS 1.3 has no RSA key exchange at all, so a
    modern default refuses these chargers outright. They must be named, and
    the maximum version must be pinned to TLS 1.2, or nothing connects.
    """
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.maximum_version = ssl.TLSVersion.TLSv1_2  # RSA kx does not exist in 1.3
    ctx.set_ciphers("AES128-GCM-SHA256:AES256-GCM-SHA384")  # the two certified suites
    ctx.load_cert_chain(cert, key)
    return ctx


async def main() -> None:
    global ARGS
    p = argparse.ArgumentParser(description="Minimal OCPP 1.6J central system")
    p.add_argument("--host", default="0.0.0.0")
    p.add_argument("--port", type=int, default=9000)
    p.add_argument("--heartbeat", type=int, default=300, help="interval in the boot reply")
    p.add_argument("--tags", default="SPRD0001,SPRD0002,SPRD0003",
                   help="id tags this central system knows; anything else gets Invalid")
    p.add_argument("--auto", action="store_true",
                   help="press Start when the bay goes Available, Stop at --stop-at-wh")
    p.add_argument("--connector", type=int, default=1)
    p.add_argument("--tag", default="SPRD0001")
    p.add_argument("--start-after", type=float, default=3.0,
                   help="seconds between Available and RemoteStartTransaction")
    p.add_argument("--stop-at-wh", type=int, default=24800,
                   help="energy delivered before RemoteStopTransaction")
    p.add_argument("--control-port", type=int, default=9900)
    p.add_argument("--tls-cert"); p.add_argument("--tls-key")
    ARGS = p.parse_args()
    STORE.known_tags = {t.strip() for t in ARGS.tags.split(",") if t.strip()}

    ssl_ctx = build_ssl(ARGS.tls_cert, ARGS.tls_key) if ARGS.tls_cert else None
    scheme = "wss" if ssl_ctx else "ws"
    LOG.info("SPERO mock CSMS (OCPP 1.6J) on %s://%s:%s/1.6/<chargePointId>",
             scheme, ARGS.host, ARGS.port)
    LOG.info("known tags: %s", ", ".join(sorted(STORE.known_tags)))
    if ARGS.auto:
        LOG.info("auto pilot: Start on connector %s with %s, Stop at %s Wh",
                 ARGS.connector, ARGS.tag, ARGS.stop_at_wh)

    asyncio.ensure_future(control_server(ARGS.control_port))
    async with serve(on_connect, ARGS.host, ARGS.port,
                     subprotocols=["ocpp1.6"], ssl=ssl_ctx):
        await asyncio.Future()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nanomalies raised this run:")
        print("\n".join(STORE.anomalies) or "  none")
        sys.exit(0)
