/**
 * The published tariff. One row, read once — every screen that quotes a price
 * quotes this one, so onboarding, the station and the receipt cannot disagree.
 */
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type PublishedTariff = {
  name: string;
  currency: string;
  energy_per_kwh: number;
  session_fee: number;
  idle_per_min: number;
  idle_grace_min: number;
  idle_cap: number | null;
};

export function useTariff() {
  const [tariff, setTariff] = useState<PublishedTariff | null>(null);
  const [error, setError] = useState<string | null>(null);
  /* NOT YET READ IS NOT THE SAME AS COULD NOT BE READ. Without this, every
     screen that quotes a price has to treat its first frame as a failure. */
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    void supabase
      .from('tariffs')
      .select('name, currency, energy_per_kwh, session_fee, idle_per_min, idle_grace_min, idle_cap')
      .eq('state', 'published')
      .order('effective_from', { ascending: false })
      .limit(1)
      .maybeSingle<PublishedTariff>()
      .then(({ data, error: e }) => {
        if (!live) return;
        setTariff(data ?? null);
        setError(e?.message ?? null);
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);

  return { tariff, error, loading };
}
