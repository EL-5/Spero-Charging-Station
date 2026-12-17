/**
 * What this driver has charged, and what the months came to.
 *
 * `v_driver_month` is the database's own monthly roll-up. The app does not sum
 * sessions to produce it — if the app and the view ever disagreed, the view
 * would be right, so the app should not be in a position to disagree.
 */
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export type PastSession = {
  id: string;
  reference: string;
  state: string;
  started_at: string;
  ended_at: string | null;
  energy_wh: number | null;
  site_id: string;
};

export type Month = {
  month: string | null;
  sessions: number | null;
  kwh: number | null;
  amount: number | null;
  idle_amount: number | null;
};

export function useHistory() {
  const { session: auth, ready } = useAuth();
  const [sessions, setSessions] = useState<PastSession[]>([]);
  const [months, setMonths] = useState<Month[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [sites, setSites] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!auth) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    const [s, m, c, sites_] = await Promise.all([
      supabase
        .from('sessions')
        .select('id, reference, state, started_at, ended_at, energy_wh, site_id')
        .order('started_at', { ascending: false })
        .limit(50),
      supabase.from('v_driver_month').select('*').order('month', { ascending: false }),
      supabase.from('session_charges').select('session_id, total'),
      supabase.from('v_sites_public').select('site_id, name'),
    ]);

    const failed = s.error ?? m.error ?? c.error ?? sites_.error;
    setLoading(false);
    if (failed) {
      setError(failed.message);
      return;
    }

    setSessions((s.data ?? []) as PastSession[]);
    setMonths((m.data ?? []) as Month[]);
    setTotals(
      Object.fromEntries(
        (c.data ?? []).map((r) => [r.session_id, Number(r.total)]),
      ) as Record<string, number>,
    );
    setSites(
      Object.fromEntries(
        (sites_.data ?? [])
          .filter((r) => r.site_id)
          .map((r) => [r.site_id as string, r.name ?? '—']),
      ),
    );
  }, [auth]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  return { sessions, months, totals, sites, loading, error, reload: load };
}
