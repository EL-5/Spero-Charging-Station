/**
 * The estate, as the database reports it. `v_sites_public` and
 * `v_site_availability` are the only two things an unauthenticated phone may
 * read — bay-level detail is behind row-level security, so nothing here invents
 * a count the database did not give.
 */
import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type SiteRow = {
  site_id: string;
  code: string | null;
  name: string | null;
  area: string | null;
  lat: number | null;
  lon: number | null;
  open_24h: boolean | null;
  opens: string | null;
  closes: string | null;
  power_ceiling_kw: number | null;
  free: number | null;
  in_use: number | null;
  unavailable: number | null;
  total: number | null;
  kw_now: number | null;
};

type State = {
  sites: SiteRow[];
  loading: boolean;
  /** The database's own words when it refuses or fails. */
  error: string | null;
};

export function useSites() {
  const [state, setState] = useState<State>({ sites: [], loading: true, error: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));

    const [sites, avail] = await Promise.all([
      supabase.from('v_sites_public').select('*'),
      supabase.from('v_site_availability').select('*'),
    ]);

    const failure = sites.error ?? avail.error;
    if (failure) {
      setState({ sites: [], loading: false, error: failure.message });
      return;
    }

    const by = new Map((avail.data ?? []).map((a) => [a.site_id, a]));
    const rows: SiteRow[] = (sites.data ?? [])
      .filter((s): s is typeof s & { site_id: string } => Boolean(s.site_id))
      .map((s) => {
        const a = by.get(s.site_id);
        return {
          ...s,
          free: a?.free ?? null,
          in_use: a?.in_use ?? null,
          unavailable: a?.unavailable ?? null,
          total: a?.total ?? null,
          kw_now: a?.kw_now ?? null,
        };
      })
      .sort((x, y) => (y.free ?? 0) - (x.free ?? 0));

    setState({ sites: rows, loading: false, error: null });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { ...state, reload: load };
}
