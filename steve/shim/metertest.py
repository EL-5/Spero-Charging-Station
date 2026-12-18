#!/usr/bin/env python3
"""
metertest.py — prove the measurand pivot without a charger, SteVe or Docker.

The pivot is where a thousandfold error hides. A charger may report its energy
register in Wh or in kWh and its power in W or in kW, and the unit field is the
only thing that says which; reading kWh as Wh understates a charge by a factor
of a thousand, and the figure would look entirely reasonable on the way past.
Every case below is a real shape taken from OCPP 1.6J's own MeterValues schema.

    python3 metertest.py           # exits 0 on success, 1 on the first failure
"""

from __future__ import annotations

import asyncio
import sys

from app import Mirror, pivot_sampled

PASS, FAIL = [], []


def check(name: str, got, want) -> None:
    ok = got == want
    (PASS if ok else FAIL).append(name)
    print(f"  {'PASS' if ok else 'FAIL'}  {name}"
          f"{'' if ok else f'  — got {got!r}, wanted {want!r}'}")


def sv(value, **kw):
    return {"value": str(value), **kw}


# 1 · THE BARE CASE. A sampledValue with no measurand is the energy register:
#     OCPP 1.6 says so and chargers rely on it.
check("a value with no measurand is the energy register",
      pivot_sampled([sv(12345)]),
      {"energy_wh": 12345})

# 2 · THE UNIT DECIDES. Same number, three units, three different answers.
check("Wh is taken as watt-hours",
      pivot_sampled([sv(2480, measurand="Energy.Active.Import.Register", unit="Wh")]),
      {"energy_wh": 2480})
check("kWh is multiplied, not taken at face value",
      pivot_sampled([sv(24.8, measurand="Energy.Active.Import.Register", unit="kWh")]),
      {"energy_wh": 24800})
check("a unit nobody expected is dropped rather than guessed at",
      pivot_sampled([sv(24.8, measurand="Energy.Active.Import.Register", unit="varh")]),
      {})

check("kW power is multiplied",
      pivot_sampled([sv(99.4, measurand="Power.Active.Import", unit="kW")]),
      {"power_w": 99400})
check("W power is not",
      pivot_sampled([sv(99400, measurand="Power.Active.Import", unit="W")]),
      {"power_w": 99400})

# 3 · A WHOLE FRAME, as a BESCORE unit sends one.
check("a full sample pivots into one row",
      pivot_sampled([
          sv(24800, measurand="Energy.Active.Import.Register", unit="Wh"),
          sv(99400, measurand="Power.Active.Import", unit="W"),
          sv(72, measurand="SoC", unit="Percent"),
          sv(398.6, measurand="Voltage", unit="V"),
          sv(249.4, measurand="Current.Import", unit="A"),
          sv(31.5, measurand="Temperature", unit="Celsius"),
      ]),
      {"energy_wh": 24800, "power_w": 99400, "soc": 72,
       "voltage_v": 398.6, "current_a": 249.4, "temp_c": 31.5})

# 4 · PER-PHASE READINGS ARE NOT THE TOTAL. Taking one would show a third of
#     the power the car is actually drawing.
check("a per-phase value is left out",
      pivot_sampled([
          sv(33100, measurand="Power.Active.Import", unit="W", phase="L1"),
          sv(33100, measurand="Power.Active.Import", unit="W", phase="L2"),
          sv(33200, measurand="Power.Active.Import", unit="W", phase="L3"),
          sv(99400, measurand="Power.Active.Import", unit="W"),
      ]),
      {"power_w": 99400})

# 5 · THE OUTLET, NOT THE INLET. A charger reports its own supply too, and the
#     figure this product shows is what the car is taking.
check("an inlet reading is left out and the outlet is kept",
      pivot_sampled([
          sv(101200, measurand="Power.Active.Import", unit="W", location="Inlet"),
          sv(99400, measurand="Power.Active.Import", unit="W", location="Outlet"),
      ]),
      {"power_w": 99400})

# 6 · NONSENSE IS DROPPED, NOT STORED. Every one of these would end up under a
#     figure on a driver's screen.
check("a non-numeric value is dropped",
      pivot_sampled([sv("n/a", measurand="Power.Active.Import", unit="W")]),
      {})
check("a negative register is dropped",
      pivot_sampled([sv(-5, measurand="Energy.Active.Import.Register", unit="Wh")]),
      {})
check("a state of charge over 100 is dropped",
      pivot_sampled([sv(140, measurand="SoC", unit="Percent")]),
      {})
check("a measurand we do not model is ignored, not crashed on",
      pivot_sampled([sv(50, measurand="RPM")]),
      {})
check("an empty frame pivots to nothing",
      pivot_sampled([]),
      {})
check("a malformed entry does not take the frame down",
      pivot_sampled(["not a dict", None, sv(100, unit="Wh")]),
      {"energy_wh": 100})

# 7 · ROUNDING. Energy, power and state of charge are whole; the electrical
#     readings keep the one decimal the column holds.
check("energy rounds to the watt-hour",
      pivot_sampled([sv(24.8004, measurand="Energy.Active.Import.Register", unit="kWh")]),
      {"energy_wh": 24800})
check("voltage keeps one decimal",
      pivot_sampled([sv(398.64, measurand="Voltage", unit="V")]),
      {"voltage_v": 398.6})



# ═══════════════ 8 · OBEYING A STOP THE DATABASE ASKED FOR ══════════════════
#
# The driver's charge limit is enforced in the database: shim_meter_value
# decides once, claims sessions.stop_requested_at in the same statement, and
# answers with stop_now. Everything below proves this process OBEYS that answer
# and never reasons about the limit itself — there is no percentage anywhere in
# these tests, and there must never be one in app.py.

class FakeSteve:
    """Records what would have been sent to SteVe."""

    def __init__(self, status: int = 200, boom: bool = False):
        self.status, self.boom = status, boom
        self.posts: list[tuple[str, dict]] = []

    async def post(self, path: str, payload: dict):
        self.posts.append((path, payload))
        if self.boom:
            raise RuntimeError("SteVe is not answering")
        return self.status, {"successResponses": [{"response": "Accepted"}]}


def drive(answer: dict, steve=None, soc=55):
    """One MeterValues frame through the real _meter_values, with the database's
    answer stubbed. Returns the mirror so its counters can be read."""
    m = Mirror.__new__(Mirror)                 # no network, no queue, no session
    m.steve, m.unplaced, m.stopped, m.stop_failed = steve, 0, 0, 0

    async def rpc(_name, _args):
        return answer
    m.rpc = rpc                                # type: ignore[method-assign]

    asyncio.run(m._meter_values("SPR-ACC-U01", {
        "connectorId": 1,
        "transactionId": 7,
        "meterValue": [{
            "timestamp": "2026-12-18T12:00:00Z",
            "sampledValue": [
                sv(1014730, measurand="Energy.Active.Import.Register", unit="Wh"),
                sv(soc, measurand="SoC", unit="Percent"),
            ],
        }],
    }))
    return m


_st = FakeSteve()
_m = drive({"applied": True, "stop_now": True, "transaction_id": 7,
            "reason_stop": "state of charge 80% reached the driver's 80% limit"}, _st)
check("a stop the database asked for is carried to SteVe",
      [p for p, _ in _st.posts], ["/operations/RemoteStopTransaction"])
check("it names the charge point and the transaction, and nothing else",
      _st.posts[0][1], {"chargeBoxIdList": ["SPR-ACC-U01"], "transactionId": 7})
check("and is counted", (_m.stopped, _m.stop_failed), (1, 0))

_st = FakeSteve()
drive({"applied": True, "stop_now": False}, _st)
check("a reading below the limit sends nothing", _st.posts, [])

_st = FakeSteve()
drive({"applied": True}, _st)
check("an answer with no verdict sends nothing", _st.posts, [])

_st = FakeSteve()
_m = drive({"applied": False, "reason": "no session for transaction 7 yet"}, _st)
check("an unplaced reading sends nothing and is counted",
      (_st.posts, _m.unplaced), ([], 1))

# A stop we are told to make but cannot: each must be counted and none may
# raise, because a mirror that throws stops mirroring everything behind it.
_m = drive({"applied": True, "stop_now": True, "transaction_id": 7}, None)
check("no path to SteVe is a counted failure, not a crash",
      (_m.stopped, _m.stop_failed), (0, 1))

_st = FakeSteve(status=500)
_m = drive({"applied": True, "stop_now": True, "transaction_id": 7}, _st)
check("SteVe refusing is a counted failure, not a crash",
      (_m.stopped, _m.stop_failed), (0, 1))

_st = FakeSteve(boom=True)
_m = drive({"applied": True, "stop_now": True, "transaction_id": 7}, _st)
check("SteVe throwing is a counted failure, not a crash",
      (_m.stopped, _m.stop_failed), (0, 1))

_st = FakeSteve()
_m = drive({"applied": True, "stop_now": True, "transaction_id": None}, _st)
check("a stop with no transaction id is refused rather than guessed",
      (_st.posts, _m.stop_failed), ([], 1))


print(f"\n{len(PASS)} passed, {len(FAIL)} failed")
sys.exit(1 if FAIL else 0)
