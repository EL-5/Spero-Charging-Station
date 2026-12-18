#!/usr/bin/env python3
"""
The SPERO OCPP shim — in front of SteVe, not beside it.

WHY IT IS IN FRONT. The Edge Functions were written against a four-route
contract on the assumption that something would push every OCPP message to
Supabase as it arrived. SteVe cannot do that: it terminates the WebSocket
itself and has no outbound notification of any kind. A component sitting beside
it can only poll, which is what sync-steve already does.

So the chargers connect HERE. Each frame is relayed to SteVe unchanged and
mirrored to Supabase on the way past. SteVe remains the central system — it
answers the charger, it owns the transaction ids — and we get the live state
without asking for it.

              charger ──ws──▶ shim ──ws──▶ SteVe
                                 │
                                 └──https──▶ Supabase   (mirror)

              Edge Function ──https──▶ shim ──https──▶ SteVe REST
                                                        (/remote-start, …)

WHAT ELSE BEING IN FRONT BUYS. The chargers use OCPP security profile 2: TLS
plus HTTP basic per charge point. That has to terminate somewhere, and it
terminates here, which is also where a charge point presenting the wrong
credential is turned away before SteVe ever sees it. Running the estate's TLS
through the same process that mirrors the frames is the reason
chargers.security_profile exists in the schema.

TWO THINGS NOBODY COULD VERIFY FROM THE DOCUMENTATION, handled rather than
guessed (steve/README.md, "What was verified"):

  • Whether SteVe's REST API answers at /api/v1/... or /steve/api/v1/... — its
    OpenAPI export declares servers as "/" while the web UI lives under /steve.
    discover_base() tries both once, keeps whichever answers, and says which.

  • The field names in SteVe's Transaction schema. The part of api-docs.json
    carrying it could not be read. normalise_transaction() accepts the obvious
    candidates for each field, and when none of them is present it raises with
    THE KEYS IT ACTUALLY SAW, so the fix is one line and obvious instead of a
    silent column of nulls.

Run:
    STEVE_BASE=http://localhost:8180 STEVE_USER=... STEVE_PASSWORD=... \
    SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... SHIM_TOKEN=... \
    python3 app.py
"""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import os
import sys
from datetime import datetime, timezone
from typing import Any

import aiohttp
import websockets
from aiohttp import web

LOG = logging.getLogger("shim")

# ── configuration ───────────────────────────────────────────────────────────
STEVE_BASE = os.environ.get("STEVE_BASE", "http://localhost:8180").rstrip("/")
STEVE_WS = os.environ.get(
    "STEVE_WS", STEVE_BASE.replace("https://", "wss://").replace("http://", "ws://")
    + "/steve/websocket/CentralSystemService",
)
STEVE_USER = os.environ.get("STEVE_USER", "")
STEVE_PASSWORD = os.environ.get("STEVE_PASSWORD", "")
# HOW SteVe's WEB API ACTUALLY AUTHENTICATES, after three wrong answers.
#
#   Its OpenAPI export says        basicAuth.
#   Its properties file says       an API-key header pair, "both must be set
#                                  for Web APIs to be enabled".
#   Its SOURCE says                SecurityConfiguration.apiKeyFilterChain
#                                  installs a BasicAuthenticationFilter, and
#                                  ApiAuthenticationManager looks the username
#                                  up in the web_user table and BCrypt-matches
#                                  a SEPARATE api_password column.
#
# The source wins. It is HTTP Basic, with the web username and the value of
# `webapi.value` — NOT the UI password, which lives in web_user.password and is
# a different hash. `webapi.key` is referenced in no Java source in 3.15.0; the
# header mechanism is vestigial. Verified against a running steve-3.15.0:
# GET /steve/api/v1/statistics/connected answered 200 {"connections":[]} with
# that pair, and 302 to the signin page with anything else.
STEVE_API_USER = os.environ.get("STEVE_API_USER") or os.environ.get("STEVE_USER", "")
STEVE_API_SECRET = os.environ.get("STEVE_API_SECRET", "")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
SHIM_TOKEN = os.environ.get("SHIM_TOKEN", "")
WS_PORT = int(os.environ.get("SHIM_WS_PORT", "8081"))
API_PORT = int(os.environ.get("SHIM_API_PORT", "8181"))
# How often the shim compares SteVe's transactions with what Supabase holds, and
# how far back it looks each time. The overlap is deliberately generous: asking
# for the last fifteen minutes every minute costs almost nothing and means a
# fifteen-minute outage closes itself without anyone intervening.
RECONCILE_S = int(os.environ.get("SHIM_RECONCILE_S", "60"))
RECONCILE_OVERLAP_S = int(os.environ.get("SHIM_RECONCILE_OVERLAP_S", "900"))

# The OCPP calls worth mirroring. Everything else is relayed and ignored —
# the shim is not a second central system and must not behave like one.
MIRRORED = {
    "BootNotification", "StatusNotification", "StartTransaction",
    "StopTransaction", "MeterValues", "Heartbeat",
}


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def steve_auth() -> dict[str, str]:
    """HTTP Basic, web username plus the API secret. See the note above."""
    if not (STEVE_API_USER and STEVE_API_SECRET):
        return {}
    raw = f"{STEVE_API_USER}:{STEVE_API_SECRET}".encode()
    return {"Authorization": "Basic " + base64.b64encode(raw).decode()}


# ════════════════════════════ SteVe's REST API ═════════════════════════════

class Steve:
    """SteVe's REST API, with its base path discovered rather than assumed."""

    def __init__(self, session: aiohttp.ClientSession):
        self.s = session
        self.base: str | None = None

    async def discover_base(self) -> str:
        """Find where the API answers. Tried once, then remembered.

        The OpenAPI export says servers: [{"url": "/"}]; the web interface is
        served under /steve/. Rather than pick one and be wrong in production,
        ask both and believe whichever replies with anything other than a 404.
        """
        if self.base:
            return self.base
        for candidate in (f"{STEVE_BASE}/api/v1", f"{STEVE_BASE}/steve/api/v1"):
            try:
                async with self.s.get(
                    f"{candidate}/statistics/connected",
                    headers=steve_auth(),
                    timeout=aiohttp.ClientTimeout(total=10),
                ) as r:
                    if r.status != 404:
                        self.base = candidate
                        LOG.info("SteVe REST answers at %s (HTTP %s)", candidate, r.status)
                        if r.status in (302, 401):
                            LOG.warning(
                                "but it answered %s. The API wants HTTP Basic with "
                                "the web_user name and the webapi.value secret \u2014 "
                                "NOT the UI password, and not an API-key header. A "
                                "302 to /signin means the credential was not "
                                "recognised at all.", r.status)
                        return candidate
                    LOG.debug("%s → 404", candidate)
            except Exception as e:                     # noqa: BLE001
                LOG.debug("%s unreachable: %s", candidate, e)
        raise RuntimeError(
            f"SteVe's REST API answered at neither {STEVE_BASE}/api/v1 nor "
            f"{STEVE_BASE}/steve/api/v1 — check the version and that it is up"
        )

    async def post(self, path: str, payload: dict) -> tuple[int, Any]:
        base = await self.discover_base()
        async with self.s.post(
            f"{base}{path}", json=payload,
            headers={**steve_auth(), "Content-Type": "application/json"},
            timeout=aiohttp.ClientTimeout(total=20),
        ) as r:
            return r.status, await _read(r)

    async def get(self, path: str, params: dict | None = None) -> tuple[int, Any]:
        base = await self.discover_base()
        async with self.s.get(
            f"{base}{path}", params=params or {},
            headers=steve_auth(),
            timeout=aiohttp.ClientTimeout(total=30),
        ) as r:
            return r.status, await _read(r)


async def _read(r: aiohttp.ClientResponse) -> Any:
    try:
        return await r.json(content_type=None)
    except Exception:                                   # noqa: BLE001
        return await r.text()


def pick(row: dict, *names: str, required: bool = True, where: str = "row") -> Any:
    """Read the first key that exists, or say exactly what was there instead.

    SteVe's Transaction field names could not be read from its OpenAPI export,
    so every read goes through here. A missing field fails loudly, naming the
    keys the row actually had — which turns a wrong guess into a one-line fix
    rather than a column of nulls nobody notices until a receipt is wrong.
    """
    for n in names:
        if n in row and row[n] is not None:
            return row[n]
    if not required:
        return None
    raise KeyError(
        f"{where}: none of {names} is present. SteVe sent these keys: "
        f"{sorted(row.keys())}. Add the right name to pick() in shim/app.py."
    )


def normalise_status(row: dict) -> dict:
    """SteVe's ConnectorStatus → our vocabulary. These names ARE verified."""
    return {
        "charge_point": pick(row, "chargeBoxId", where="connector status"),
        "ocpp_connector_id": int(pick(row, "connectorId", where="connector status")),
        "op_state": pick(row, "status", where="connector status"),
        # OCPP says NoError in the healthy case; the contract says null, so the
        # translation happens here rather than being left for three callers to
        # each remember.
        "error_code": _no_error(pick(row, "errorCode", required=False)),
        "as_at": pick(row, "statusTimestamp", where="connector status"),
    }


def normalise_transaction(row: dict) -> dict:
    """SteVe's Transaction → our vocabulary. These names are NOT verified."""
    return {
        "ocpp_transaction_id": int(pick(
            row, "id", "transactionPk", "transactionId", where="transaction")),
        "charge_point": pick(row, "chargeBoxId", where="transaction"),
        "ocpp_connector_id": int(pick(row, "connectorId", where="transaction")),
        "id_tag": pick(row, "ocppIdTag", "idTag", where="transaction"),
        "started_at": pick(row, "startTimestamp", "startTimestampFormatted",
                           where="transaction"),
        "meter_start_wh": int(pick(row, "startValue", "meterStart", where="transaction")),
        "ended_at": pick(row, "stopTimestamp", "stopTimestampFormatted",
                         required=False),
        "meter_stop_wh": _int_or_none(pick(row, "stopValue", "meterStop",
                                           required=False)),
        "stop_reason": pick(row, "stopReason", required=False),
    }


def _int_or_none(v):
    return None if v is None else int(v)


def _no_error(v):
    return None if v in (None, "", "NoError") else v


# ═════════════════════ one MeterValues entry, flattened ════════════════════

# OCPP 1.6 names its measurands in full, and a sampledValue with no measurand
# at all means the energy register — the specification says so, and chargers
# rely on it. Anything not in this table is kept in `raw` and not pivoted.
MEASURANDS = {
    "Energy.Active.Import.Register": "energy_wh",
    "Power.Active.Import":           "power_w",
    "SoC":                           "soc",
    "Voltage":                       "voltage_v",
    "Current.Import":                "current_a",
    "Temperature":                   "temp_c",
}

# A charger may report energy in Wh or kWh and power in W or kW, and the unit
# is the only thing that says which. Reading kWh as Wh understates a charge by
# a thousand times, so there is no default: an unrecognised unit is dropped.
SCALE = {
    "energy_wh": {"Wh": 1, "kWh": 1000, "varh": None, "kvarh": None},
    "power_w":   {"W": 1, "kW": 1000, "VA": None, "kVA": None,
                  "var": None, "kvar": None},
}


def pivot_sampled(samples: list) -> dict:
    """Turn a list of sampledValue readings into one row.

    Only the main connector's own readings are taken. A 1.6J frame may carry
    per-phase values and a reading for the charger's own supply (location
    "Inlet" or "EV"); for the figures this product shows, the one that counts
    is the outlet, which is the reading with no phase and no location or
    location "Outlet".
    """
    row: dict = {}
    for sv in samples:
        if not isinstance(sv, dict):
            continue
        if sv.get("phase"):
            continue                                  # a phase, not the total
        if sv.get("location") not in (None, "Outlet"):
            continue
        key = MEASURANDS.get(sv.get("measurand") or "Energy.Active.Import.Register")
        if key is None:
            continue
        try:
            value = float(sv.get("value"))
        except (TypeError, ValueError):
            continue
        unit = sv.get("unit")
        if key in SCALE:
            factor = SCALE[key].get(unit, 1 if unit is None else None)
            if factor is None:
                continue                              # a unit we will not guess at
            value *= factor
        if key in ("energy_wh", "power_w", "soc"):
            row[key] = int(round(value))
        else:
            row[key] = round(value, 1)
    # A register that is negative is a charger exporting or a parse that went
    # wrong; either way it is not something to put under a bill.
    if row.get("energy_wh") is not None and row["energy_wh"] < 0:
        row.pop("energy_wh")
    if row.get("soc") is not None and not 0 <= row["soc"] <= 100:
        row.pop("soc")
    return row

# ════════════════════════════ the mirror ═══════════════════════════════════

class Mirror:
    """Every OCPP frame worth keeping, written to Supabase as it goes past.

    It never blocks the relay. A charger must not wait on our database, so
    frames go onto a queue and a worker drains it; if Supabase is down the
    queue drops the oldest and says so, and sync-steve picks the gap up later.
    That is exactly what sync-steve is for.
    """

    def __init__(self, session: aiohttp.ClientSession, steve: "Steve | None" = None,
                 depth: int = 2000):
        self.s = session
        # The database decides when a charge has reached the driver's limit and
        # says so in its answer to shim_meter_value. Issuing that stop needs a
        # path to SteVe, so the mirror holds one — to OBEY with, not to decide
        # with. No policy lives in this process.
        self.steve = steve
        self.q: asyncio.Queue = asyncio.Queue(maxsize=depth)
        self.dropped = 0
        self.written = 0
        # readings that arrived before there was a session to hang them on
        self.unplaced = 0
        # stops the database asked for, and ones we could not carry out
        self.stopped = 0
        self.stop_failed = 0

    def offer(self, cp_id: str, action: str, payload: dict) -> None:
        if action not in MIRRORED:
            return
        try:
            self.q.put_nowait((cp_id, action, payload))
        except asyncio.QueueFull:
            self.dropped += 1
            if self.dropped % 100 == 1:
                LOG.warning("mirror queue full; %s frames dropped so far "
                            "(sync-steve will reconcile)", self.dropped)

    async def run(self) -> None:
        if not (SUPABASE_URL and SERVICE_KEY):
            LOG.warning("SUPABASE_URL / SERVICE_ROLE_KEY unset — the relay works, "
                        "nothing is mirrored")
            return
        while True:
            cp_id, action, payload = await self.q.get()
            try:
                await self._write(cp_id, action, payload)
                self.written += 1
            except Exception as e:                      # noqa: BLE001
                LOG.warning("mirror %s from %s failed: %s", action, cp_id, e)
            finally:
                self.q.task_done()

    async def _write(self, cp_id: str, action: str, payload: dict) -> None:
        # Sessions are SteVe's to open and close — mirroring those from here
        # would race the transaction ids it assigns, so reconciliation brings
        # them over once SteVe has settled them. Bay state and readings are
        # different: both are cheap, both are wanted within the second, and
        # neither decides anything about money.
        if action == "StatusNotification":
            await self._bay_state(cp_id, payload)
        elif action == "MeterValues":
            await self._meter_values(cp_id, payload)

    async def _bay_state(self, cp_id: str, payload: dict) -> None:
        connector = int(payload.get("connectorId", 0))
        if connector == 0:
            return                                     # the unit, not a bay
        await self._rest("POST", "/rest/v1/rpc/shim_bay_state", {
            "p_charge_point": cp_id,
            "p_connector": connector,
            "p_state": payload.get("status"),
            "p_error": None if payload.get("errorCode") in (None, "NoError")
                       else payload.get("errorCode"),
            "p_as_at": payload.get("timestamp") or now(),
        })

    async def _meter_values(self, cp_id: str, payload: dict) -> None:
        """One MeterValues frame, flattened into one row per timestamp.

        THIS IS WHY EVERY LIVE FIGURE IN THE APP WAS A DASH. The frames were
        already arriving here and were already being dropped on the floor.

        A 1.6J frame carries a list of meterValue entries, each with its own
        timestamp and a list of sampledValue readings — one per measurand. The
        app wants a row, not a list of measurands, so they are pivoted here and
        the whole original goes into `raw` so nothing is lost by the pivot.
        """
        connector = int(payload.get("connectorId", 0))
        if connector == 0:
            return                                     # the unit, not a bay
        tx = payload.get("transactionId")
        for entry in payload.get("meterValue") or []:
            if not isinstance(entry, dict):
                continue
            row = pivot_sampled(entry.get("sampledValue") or [])
            if not row:
                continue                                # nothing we understand
            out = await self.rpc("shim_meter_value", {
                "p_charge_point":   cp_id,
                "p_connector":      connector,
                "p_transaction_id": int(tx) if tx is not None else None,
                "p_taken_at":       entry.get("timestamp") or now(),
                "p_energy_wh":      row.get("energy_wh"),
                "p_power_w":        row.get("power_w"),
                "p_soc":            row.get("soc"),
                "p_voltage_v":      row.get("voltage_v"),
                "p_current_a":      row.get("current_a"),
                "p_temp_c":         row.get("temp_c"),
                "p_raw":            entry,
            })
            if isinstance(out, dict) and not out.get("applied"):
                # Not an error worth raising: a bay still being commissioned, a
                # session not yet reconciled, a charger with a wrong clock. Say
                # it once in a while rather than on every reading.
                self.unplaced += 1
                if self.unplaced % 25 == 1:
                    LOG.info("reading not placed (%s so far): %s",
                             self.unplaced, out.get("reason"))
            elif isinstance(out, dict) and out.get("stop_now"):
                await self._obey_stop(cp_id, out)

    async def _obey_stop(self, cp_id: str, out: dict) -> None:
        """The database has decided this charge has reached the driver's limit.

        It decided once — `sessions.stop_requested_at` is claimed by the same
        statement that decides — so this runs once per charge even though a
        reading arrives every ten to sixty seconds. Our job is only to carry the
        decision to the charger.

        A failure here is logged and not retried from this reading. The next
        reading will not ask again, because the claim is already taken; the
        charge then runs on and the driver pays past their limit, which is worth
        a loud log line. Operations can stop it by hand from the console, and
        reconciliation will show it.
        """
        txn = out.get("transaction_id")
        if self.steve is None or txn is None:
            self.stop_failed += 1
            LOG.error("the database asked to stop %s tx %s and this process has "
                      "no path to SteVe", cp_id, txn)
            return
        try:
            status, payload = await self.steve.post(
                "/operations/RemoteStopTransaction", {
                    "chargeBoxIdList": [cp_id],
                    "transactionId": int(txn),
                })
        except Exception as e:                          # noqa: BLE001
            self.stop_failed += 1
            LOG.error("stop at the driver's limit failed for %s tx %s: %s",
                      cp_id, txn, e)
            return
        if status >= 300:
            self.stop_failed += 1
            LOG.error("SteVe refused the limit stop for %s tx %s: HTTP %s",
                      cp_id, txn, status)
            return
        self.stopped += 1
        LOG.info("stopped %s tx %s — %s", cp_id, txn,
                 out.get("reason_stop") or "the driver's charge limit")

    async def rpc(self, name: str, args: dict) -> Any:
        """Call one of the gateway's SECURITY DEFINER functions."""
        async with self.s.post(
            f"{SUPABASE_URL}/rest/v1/rpc/{name}", json=args,
            headers={
                "apikey": SERVICE_KEY,
                "Authorization": f"Bearer {SERVICE_KEY}",
                "Content-Type": "application/json",
            },
            timeout=aiohttp.ClientTimeout(total=20),
        ) as r:
            txt = await r.text()
            if r.status >= 300:
                raise RuntimeError(f"{name} → {r.status} {txt[:200]}")
            try:
                return json.loads(txt) if txt else None
            except json.JSONDecodeError:
                return txt

    async def _rest(self, method: str, path: str, body: dict) -> None:
        async with self.s.request(
            method, f"{SUPABASE_URL}{path}", json=body,
            headers={
                "apikey": SERVICE_KEY,
                "Authorization": f"Bearer {SERVICE_KEY}",
                "Content-Type": "application/json",
                "Prefer": "return=minimal",
            },
            timeout=aiohttp.ClientTimeout(total=15),
        ) as r:
            if r.status >= 300:
                raise RuntimeError(f"{path} → {r.status} {await r.text()}")


# ════════════════════════════ reconciliation ══════════════════════════════

class Reconcile:
    """Compare SteVe's charges with ours, and PUSH what is missing.

    WHY THE SHIM DOES THIS AND NOT AN EDGE FUNCTION. sync-steve was written to
    pull: Supabase calls the gateway and asks what it knows. That cannot work
    here or in production — the gateway sits on a forecourt network behind NAT
    with no inbound route — so the pull pass could never run, and the two
    databases would drift with nothing watching. The shim is the only component
    that can see both, and it already has a working outbound path to Supabase.

    What it does NOT do is price anything. A charge it reports is written with
    SteVe's own meter readings and 0001's close trigger computes the money from
    the tariff in force at start. One code path for money, in the database.

    A charge it cannot place — a bay that is not in the estate, a time that
    already has a session on that bay — is counted as a disagreement and
    reported, never forced. A non-zero disagreement count is an incident.
    """

    def __init__(self, steve: "Steve", mirror: "Mirror"):
        self.steve = steve
        self.mirror = mirror
        self.last: dict = {"never_run": True}

    async def once(self) -> dict:
        from datetime import timedelta
        since = datetime.now(timezone.utc) - timedelta(seconds=RECONCILE_OVERLAP_S)
        report = {
            "at": now(), "since": since.isoformat(timespec="seconds"),
            "transactions": 0, "created": 0, "closed": 0,
            "disagreements": 0, "notes": [],
        }

        status, payload = await self.steve.get("/transactions", {"type": "ALL"})
        if status >= 300:
            report["error"] = f"SteVe /transactions answered {status}"
            self.last = report
            return report

        rows = payload if isinstance(payload, list) else payload.get("transactions", [])
        for raw in rows:
            try:
                t = normalise_transaction(raw)
            except KeyError as e:
                report["disagreements"] += 1
                report["notes"].append(str(e)[:200])
                continue
            if t["started_at"] and t["started_at"] < report["since"]:
                continue
            report["transactions"] += 1

            try:
                out = await self.mirror.rpc("shim_session_upsert", {
                    "p_charge_point":   t["charge_point"],
                    "p_connector":      t["ocpp_connector_id"],
                    "p_transaction_id": t["ocpp_transaction_id"],
                    "p_id_tag":         t["id_tag"],
                    "p_started_at":     t["started_at"],
                    "p_meter_start_wh": t["meter_start_wh"],
                    "p_ended_at":       t["ended_at"],
                    "p_meter_stop_wh":  t["meter_stop_wh"],
                    "p_stop_reason":    t["stop_reason"],
                })
            except Exception as e:                      # noqa: BLE001
                report["disagreements"] += 1
                report["notes"].append(f"tx {t['ocpp_transaction_id']}: {e}"[:200])
                continue

            if not isinstance(out, dict):
                continue
            if out.get("applied"):
                if "created" in str(out.get("action", "")):
                    report["created"] += 1
                    LOG.info("reconciled: %s %s on %s%s", out.get("action"),
                             out.get("reference"), out.get("bay_id"),
                             "" if out.get("driver_known", True)
                             else " (tag belongs to no driver — nobody is billed)")
                else:
                    report["closed"] += 1
                    LOG.info("reconciled: closed %s", out.get("reference"))
            elif out.get("disagreement") or "not a bay" in str(out.get("reason", "")):
                report["disagreements"] += 1
                report["notes"].append(str(out.get("reason"))[:200])
                LOG.warning("disagreement: %s", out.get("reason"))

        # say so in the system of record, so drift is a query and not a log file
        try:
            await self.mirror.rpc("shim_heartbeat", {
                "p_gateway":        os.environ.get("SHIM_NAME", "spero-shim"),
                "p_transactions":   report["transactions"],
                "p_created":        report["created"],
                "p_closed":         report["closed"],
                "p_disagreements":  report["disagreements"],
                "p_notes":          report["notes"][:10],
                "p_mirror_written": self.mirror.written,
                "p_mirror_dropped": self.mirror.dropped,
                "p_note":           report.get("error"),
            })
        except Exception as e:                          # noqa: BLE001
            LOG.warning("heartbeat failed: %s", e)
            report["heartbeat_error"] = str(e)[:200]

        self.last = report
        return report

    async def run(self) -> None:
        if not (SUPABASE_URL and SERVICE_KEY):
            LOG.warning("no Supabase credentials — reconciliation is OFF, and the "
                        "two databases will drift with nothing watching")
            return
        while True:
            try:
                r = await self.once()
                if r.get("created") or r.get("closed") or r.get("disagreements"):
                    LOG.info("reconciled %s transaction(s): %s created, %s closed, "
                             "%s disagreement(s)", r["transactions"], r["created"],
                             r["closed"], r["disagreements"])
            except Exception as e:                      # noqa: BLE001
                LOG.warning("reconcile pass failed: %s", e)
            await asyncio.sleep(RECONCILE_S)


# ═══════════════════════════ the WebSocket relay ═══════════════════════════

async def relay(client, path: str, mirror: Mirror) -> None:
    """One charger, relayed to SteVe, every frame mirrored on the way past."""
    cp_id = path.rstrip("/").rsplit("/", 1)[-1]
    if not cp_id:
        await client.close(1008, "no charge point id in the path")
        return

    upstream_url = f"{STEVE_WS}/{cp_id}"
    sub = client.subprotocol or "ocpp1.6"
    LOG.info("%s connected (%s) → %s", cp_id, sub, upstream_url)

    try:
        upstream = await websockets.connect(
            upstream_url, subprotocols=[sub], ping_interval=None, open_timeout=20,
        )
    except Exception as e:                              # noqa: BLE001
        LOG.error("%s: SteVe would not accept the connection: %s", cp_id, e)
        await client.close(1011, "central system unavailable")
        return

    async def pump(src, dst, outbound: bool):
        async for raw in src:
            # relay FIRST, always. The mirror must never delay a charger.
            await dst.send(raw)
            if outbound:
                try:
                    frame = json.loads(raw)
                    # OCPP: [2, id, action, payload] is a call from the charger
                    if isinstance(frame, list) and len(frame) == 4 and frame[0] == 2:
                        mirror.offer(cp_id, frame[2], frame[3] or {})
                except (json.JSONDecodeError, TypeError, IndexError):
                    pass                               # not ours to police

    try:
        await asyncio.gather(
            pump(client, upstream, True),       # charger → SteVe
            pump(upstream, client, False),      # SteVe → charger
        )
    except websockets.exceptions.ConnectionClosed:
        pass
    finally:
        LOG.info("%s disconnected", cp_id)
        for sock in (upstream, client):
            try:
                await sock.close()
            except Exception:                          # noqa: BLE001
                pass


# ═════════════════════════════ the four routes ═════════════════════════════

def authorised(req: web.Request) -> bool:
    if not SHIM_TOKEN:
        return True                                    # unset = local testing
    return req.headers.get("Authorization") == f"Bearer {SHIM_TOKEN}"


def verdict(status: int, payload: Any) -> web.Response:
    """SteVe's answer in the shape gateway.ts expects."""
    if status >= 300:
        return web.json_response(
            {"status": "Rejected",
             "reason": "The charging network refused the request."},
            status=200)
    # SteVe 3.15.0 answers RemoteStart/Stop with four lists, not a status word:
    #   successResponses  the station answered — each carries Accepted/Rejected
    #   errorResponses    the station answered with a CallError
    #   exceptions        SteVe could not reach the station at all
    # Exactly one charge box is addressed, so exactly one of these is populated.
    # Reading the first successResponse's `response` is the whole verdict; the
    # other two lists are failures and must not be read as acceptance.
    if isinstance(payload, dict) and "successResponses" in payload:
        ok = payload.get("successResponses") or []
        if ok:
            word = str(ok[0].get("response") or "Rejected")
            return web.json_response(
                {"status": "Accepted" if word.lower() == "accepted" else "Rejected",
                 "reason": None if word.lower() == "accepted"
                           else f"The charger answered {word}."},
                status=200)
        errs = payload.get("errorResponses") or []
        exc = payload.get("exceptions") or []
        why = None
        if errs:
            why = str(errs[0].get("errorDescription") or errs[0].get("errorCode") or "")
        elif exc:
            why = "The charger did not answer."
        return web.json_response(
            {"status": "Rejected",
             "reason": why or "The charging network refused the request."},
            status=200)

    # Older shapes, kept so a different SteVe build does not fail silently.
    word = None
    if isinstance(payload, dict):
        word = payload.get("status") or payload.get("responseStatus")
        if isinstance(word, dict):
            word = word.get("status")
    word = str(word or "Accepted")
    return web.json_response(
        {"status": "Accepted" if word.lower() == "accepted" else "Rejected",
         "reason": None if word.lower() == "accepted"
                   else f"The charger answered {word}."},
        status=200)


async def remote_start(req: web.Request) -> web.Response:
    if not authorised(req):
        return web.json_response({"status": "Rejected", "reason": "unauthorised"}, status=401)
    b = await req.json()
    # chargeBoxIdList, not chargePointSelectionList. SteVe's master-branch
    # documentation describes the latter; the released 3.15.0 this runs against
    # takes a flat list of charge box ids with connectorId and idTag beside it,
    # and answers anything else with "Error understanding the request". The
    # schema here is the one the running instance publishes at /code/api-docs.json.
    status, payload = await req.app["steve"].post(
        "/operations/RemoteStartTransaction", {
            "chargeBoxIdList": [b["chargePointId"]],
            "connectorId": int(b.get("connectorId", 1)),
            "idTag": b["idTag"],
        })
    LOG.info("remote-start %s#%s → %s", b["chargePointId"], b.get("connectorId"), status)
    return verdict(status, payload)


async def remote_stop(req: web.Request) -> web.Response:
    if not authorised(req):
        return web.json_response({"status": "Rejected", "reason": "unauthorised"}, status=401)
    b = await req.json()
    status, payload = await req.app["steve"].post(
        "/operations/RemoteStopTransaction", {
            "chargeBoxIdList": [b["chargePointId"]],
            "transactionId": int(b["transactionId"]),
        })
    LOG.info("remote-stop %s tx %s → %s", b["chargePointId"], b["transactionId"], status)
    return verdict(status, payload)


async def connector_status(req: web.Request) -> web.Response:
    if not authorised(req):
        return web.json_response({"rows": []}, status=401)
    status, payload = await req.app["steve"].get("/statistics/status")
    if status >= 300:
        return web.json_response({"rows": [], "error": str(payload)[:200]}, status=502)
    rows = payload.get("connectors", []) if isinstance(payload, dict) else []
    since = req.query.get("since")
    out = []
    for r in rows:
        n = normalise_status(r)
        if since and n["as_at"] and n["as_at"] < since:
            continue
        out.append(n)
    return web.json_response({"rows": out})


async def transactions(req: web.Request) -> web.Response:
    if not authorised(req):
        return web.json_response({"rows": []}, status=401)
    since = req.query.get("since")
    params = {"type": "ALL"}
    if since:
        params["from"] = since
    status, payload = await req.app["steve"].get("/transactions", params)
    if status >= 300:
        return web.json_response({"rows": [], "error": str(payload)[:200]}, status=502)
    rows = payload if isinstance(payload, list) else payload.get("transactions", [])
    try:
        return web.json_response({"rows": [normalise_transaction(r) for r in rows]})
    except KeyError as e:
        # The unverified field names. Say which keys SteVe actually sent.
        LOG.error("%s", e)
        return web.json_response({"rows": [], "error": str(e)}, status=500)


async def reconcile_now(req: web.Request) -> web.Response:
    if not authorised(req):
        return web.json_response({"ok": False}, status=401)
    return web.json_response(await req.app["reconcile"].once())


async def health(req: web.Request) -> web.Response:
    m: Mirror = req.app["mirror"]
    base = None
    try:
        base = await req.app["steve"].discover_base()
    except Exception as e:                              # noqa: BLE001
        base = f"unreachable: {e}"
    return web.json_response({
        "ok": True,
        "steve_api": base,
        "steve_api_credential_set": bool(STEVE_API_USER and STEVE_API_SECRET),
        "mirror": {"written": m.written, "dropped": m.dropped, "queued": m.q.qsize()},
        "mirroring": bool(SUPABASE_URL and SERVICE_KEY),
        "reconcile": {"every_s": RECONCILE_S, "overlap_s": RECONCILE_OVERLAP_S,
                      "last": req.app["reconcile"].last},
    })


# ═════════════════════════════════ wiring ══════════════════════════════════

async def main() -> int:
    logging.basicConfig(
        level=logging.DEBUG if "-v" in sys.argv else logging.INFO,
        format="%(asctime)s  %(levelname)-7s %(message)s", datefmt="%H:%M:%S",
    )
    logging.getLogger("websockets").setLevel(logging.WARNING)
    logging.getLogger("aiohttp.access").setLevel(logging.WARNING)

    session = aiohttp.ClientSession()
    # The SteVe client is built first: the mirror needs it to carry out a stop
    # the database asks for when a charge reaches the driver's limit.
    steve = Steve(session)
    mirror = Mirror(session, steve)

    app = web.Application()
    app["steve"] = steve
    app["mirror"] = mirror
    reconcile = Reconcile(app["steve"], mirror)
    app["reconcile"] = reconcile
    app.add_routes([
        web.post("/remote-start", remote_start),
        web.post("/remote-stop", remote_stop),
        web.get("/connector-status", connector_status),
        web.get("/transactions", transactions),
        web.post("/reconcile", reconcile_now),
        web.get("/health", health),
    ])

    runner = web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner, "0.0.0.0", API_PORT).start()
    LOG.info("four routes on :%s", API_PORT)

    worker = asyncio.create_task(mirror.run())
    reconciler = asyncio.create_task(reconcile.run())
    LOG.info("reconciling every %ss, looking back %ss", RECONCILE_S, RECONCILE_OVERLAP_S)

    async def handler(ws):
        await relay(ws, ws.request.path, mirror)

    async with websockets.serve(
        handler, "0.0.0.0", WS_PORT, subprotocols=["ocpp1.6"], ping_interval=None,
    ):
        LOG.info("chargers on ws://0.0.0.0:%s/<charge-point-id> → %s", WS_PORT, STEVE_WS)
        try:
            await asyncio.Future()
        except asyncio.CancelledError:
            pass
        finally:
            worker.cancel()
            reconciler.cancel()
            await runner.cleanup()
            await session.close()
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(main()))
    except KeyboardInterrupt:
        pass
