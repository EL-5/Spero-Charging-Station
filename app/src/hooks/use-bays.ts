/**
 * The bays at one site, as the estate reports them. `v_bays_public` is the
 * derived public state — free, in use, faulted, offline — and it is the same
 * view start-charge checks before it will start anything, so what the driver
 * sees and what the function decides cannot disagree.
 */
import { useCallback, useEffect, useState } from 'react';

import type { Standard } from '@/lib/enums';
import { supabase } from '@/lib/supabase';

export type Bay = {
  bay_id: string;
  bay_no: number | null;
  public_state: string | null;
  rated_kw: number | null;
  site_code: string | null;
  site_name: string | null;
  standard: Standard | null;
};

export function useBays(siteCode: string | undefined) {
  const [bays, setBays] = useState<Bay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!siteCode) return;
    setLoading(true);
    setError(null);

    const { data, error: e } = await supabase
      .from('v_bays_public')
      .select('*')
      .eq('site_code', siteCode)
      .order('bay_no');

    setLoading(false);
    if (e) {
      setError(e.message);
      return;
    }
    setBays((data ?? []).filter((b) => b.bay_id !== null) as Bay[]);
  }, [siteCode]);

  useEffect(() => {
    void load();
  }, [load]);

  return { bays, loading, error, reload: load };
}

/** One bay, by id. The bay screen arrives by deep link or QR, so it cannot
 *  assume the site screen has already been visited. */
export function useBay(bayId: string | undefined) {
  const [bay, setBay] = useState<Bay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!bayId) return;
    setLoading(true);
    setError(null);

    const { data, error: e } = await supabase
      .from('v_bays_public')
      .select('*')
      .eq('bay_id', bayId)
      .maybeSingle();

    setLoading(false);
    if (e) {
      setError(e.message);
      return;
    }
    setBay((data as Bay | null) ?? null);
  }, [bayId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { bay, loading, error, reload: load };
}
