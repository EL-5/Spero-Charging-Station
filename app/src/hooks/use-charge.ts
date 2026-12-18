/**
 * The live charge.
 *
 * Three rules shape this file, and they are the reason it is not simply a
 * polling loop:
 *
 *  1. NO FIGURE IS COMPUTED IN A CLIENT. Not "computed carefully" — not
 *     computed. Every cedi on this screen comes from `v_session_live`, which
 *     the database builds with `price_session`, the same function the close
 *     trigger uses to write the bill. The running figure and the receipt are
 *     therefore produced by one piece of code, and the only difference between
 *     them is the final meter reading.
 *
 *     This file used to multiply kWh by the tariff itself, and claimed in this
 *     comment that it was the same arithmetic. It was not: it billed
 *     `idle_accrued_seconds` — grace period included — where the database bills
 *     the billable remainder, and it ignored `idle_cap`. The driver was shown
 *     an idle fee they would never be charged. That is what happens to a second
 *     implementation, every time.
 *
 *  2. A STALE READING IS SHOWN AS STALE, NEVER AS LIVE. Chargers send a meter
 *     value every 30 seconds or so. If none has arrived for STALE_AFTER_MS the
 *     screen must say so rather than keep displaying the last number as though
 *     it were now.
 *
 *  3. REOPENING THE APP MID-CHARGE MUST WORK. Nothing here depends on having
 *     been present when the charge started: the open session is found by
 *     query, and Realtime is an optimisation on top of that, not the source.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/** Two missed meter values. A charger reporting every 30s gets some slack. */
export const STALE_AFTER_MS = 90_000;

export type LiveSession = {
  id: string;
  reference: string;
  state: 'starting' | 'charging' | 'suspended' | 'finishing' | 'closed' | 'aborted';
  site_id: string;
  connector_id: string;
  started_at: string;
  ended_at: string | null;
  energy_wh: number | null;
  meter_start_wh: number;
  last_meter_at: string | null;
  idle_seconds: number;
  idle_accrued_seconds: number;
  tariff_id: string;
  stop_reason: string | null;
};

export type Reading = {
  taken_at: string;
  power_w: number | null;
  energy_wh: number | null;
  soc: number | null;
};

/**
 * What the charge costs so far, as the DATABASE has it. Read, never reckoned.
 * `stop_requested_at` is present once migration 0016 is applied; the view is
 * selected with `*` so the app works either side of it.
 */
export type Money = {
  session_id: string;
  stop_requested_at?: string | null;
  as_at: string | null;
  delivered_wh: number;
  power_w: number | null;
  soc: number | null;
  energy_kwh: number;
  energy_amount: number;
  session_fee: number;
  idle_min: number;
  idle_accrued_min: number;
  idle_amount: number;
  total: number;
  stale: boolean;
};

/** The tariff, for showing the driver the RATE they agreed to — the working
 *  behind a figure, never a term in one. */
export type Tariff = {
  energy_per_kwh: number;
  session_fee: number;
  idle_per_min: number;
  idle_grace_min: number;
  currency: string;
};

const OPEN: LiveSession['state'][] = ['starting', 'charging', 'suspended', 'finishing'];

export function useCharge(sessionId?: string) {
  const { session: auth, ready } = useAuth();
  const [charge, setCharge] = useState<LiveSession | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [tariff, setTariff] = useState<Tariff | null>(null);
  const [live, setLive] = useState<Money | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Re-rendered on a timer so staleness is a function of NOW, not of the last
  // row that happened to arrive. A screen that only recomputes on new data can
  // never notice that no data came.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    if (!auth) {
      setCharge(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    let q = supabase
      .from('sessions')
      .select(
        'id, reference, state, site_id, connector_id, started_at, ended_at, energy_wh, ' +
          'meter_start_wh, last_meter_at, idle_seconds, idle_accrued_seconds, tariff_id, stop_reason',
      );

    // Named session, or whichever of this driver's charges is still open. RLS
    // already restricts the rows to this driver's own.
    q = sessionId ? q.eq('id', sessionId) : q.in('state', OPEN);

    const { data, error: e } = await q
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle<LiveSession>();

    if (e) {
      setLoading(false);
      setError(e.message);
      return;
    }

    setCharge(data ?? null);

    if (data) {
      const [{ data: last }, { data: t }, { data: money }] = await Promise.all([
        supabase
          .from('meter_values')
          .select('taken_at, power_w, energy_wh, soc')
          .eq('session_id', data.id)
          .order('taken_at', { ascending: false })
          .limit(1)
          .maybeSingle<Reading>(),
        supabase
          .from('tariffs')
          .select('energy_per_kwh, session_fee, idle_per_min, idle_grace_min, currency')
          .eq('id', data.tariff_id)
          .maybeSingle<Tariff>(),
        // Priced by the database. `*` rather than a column list so that adding
        // a column to the view never needs a release of the app.
        supabase
          .from('v_session_live')
          .select('*')
          .eq('session_id', data.id)
          .maybeSingle<Money>(),
      ]);
      setReading(last ?? null);
      setTariff(t ?? null);
      setLive(money ?? null);
    } else {
      setReading(null);
      setTariff(null);
      setLive(null);
    }

    setLoading(false);
  }, [auth, sessionId]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  // Realtime. An optimisation over the query above, never the source of truth:
  // if the socket never connects the screen still works, a second later.
  const id = charge?.id;
  const reload = useRef(load);
  reload.current = load;

  /** Re-read only the priced row. Cheaper than a full reload, and it is the
   *  one thing a new meter reading always changes. */
  const pullLive = useRef(async () => {});
  pullLive.current = async () => {
    if (!id) return;
    const { data } = await supabase
      .from('v_session_live')
      .select('*')
      .eq('session_id', id)
      .maybeSingle<Money>();
    if (data) setLive(data);
  };

  useEffect(() => {
    if (!id) return;

    const channel = supabase
      .channel(`charge:${id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `id=eq.${id}` },
        (payload) => setCharge((c) => (c ? { ...c, ...(payload.new as LiveSession) } : c)),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'meter_values', filter: `session_id=eq.${id}` },
        (payload) => {
          const r = payload.new as Reading;
          setReading((prev) => (!prev || r.taken_at >= prev.taken_at ? r : prev));
          // The reading itself can be taken from the socket; the money it
          // implies cannot, because this app does not do that arithmetic. Ask
          // the database what the charge now costs.
          void pullLive.current();
        },
      )
      .subscribe();

    // Belt and braces: a phone that slept through the whole charge gets a fresh
    // read when it wakes, because the socket will have missed everything.
    const refresh = setInterval(() => void reload.current(), 30_000);

    return () => {
      clearInterval(refresh);
      void supabase.removeChannel(channel);
    };
  }, [id]);

  const open = charge ? OPEN.includes(charge.state) : false;

  const lastAt = reading?.taken_at ?? charge?.last_meter_at ?? null;
  const ageMs = lastAt ? Date.now() - new Date(lastAt).getTime() : null;
  const stale = open && (ageMs === null || ageMs > STALE_AFTER_MS);

  /* `sessions.energy_wh` is written ONCE, by the close trigger, from the
     gateway's own stop reading. During a charge it is null — so until now
     "Delivered" was a dash for the whole of every session, even with readings
     arriving. The live figure is the latest register minus the one the charge
     started at, which is the same arithmetic the close trigger does. */
  const kwh =
    live?.energy_kwh != null
      ? Number(live.energy_kwh)
      : charge?.energy_wh != null
        ? charge.energy_wh / 1000
        : null;
  const kw = reading?.power_w != null ? reading.power_w / 1000 : null;

  /**
   * What it costs so far. Not an estimate of the arithmetic — the database's
   * own figure, from the same function that will write the receipt. It is
   * still provisional, because the charge is still running and the last meter
   * reading is not the final one, and the screen says that. What it is not is
   * a second opinion.
   */
  const estimate = live?.total != null ? Number(live.total) : null;

  /** Minutes to the setpoint at the current rate. Null when nothing is known —
   *  a countdown invented from no data is worse than no countdown. */
  const minutesTo = (targetPct: number | null): number | null => {
    if (!open || kw == null || kw <= 0 || reading?.soc == null || targetPct == null) return null;
    if (reading.soc >= targetPct) return 0;
    // Without the car's pack size this cannot be honest, so the caller supplies
    // it; see use-charge-estimate in the screens that have a vehicle.
    return null;
  };

  return {
    charge,
    reading,
    live,
    minutesTo,
    tariff,
    loading,
    error,
    open,
    stale,
    ageMs,
    kwh,
    kw,
    soc: reading?.soc ?? null,
    estimate,
    reload: load,
  };
}
