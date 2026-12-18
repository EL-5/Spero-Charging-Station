/**
 * The receipt. Every line comes from the database: `session_charges` holds the
 * figures, written once by the close trigger, and `v_session_charge_lines`
 * breaks them out in the order they should be read. The app adds no arithmetic
 * of its own — `total = energy + fee + idle` is a CHECK constraint, not a sum
 * performed here.
 */
import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type ChargeLine = {
  line_no: number | null;
  kind: string | null;
  quantity: number | null;
  unit: string | null;
  amount: number | null;
};

export type Charges = {
  session_id: string;
  energy_kwh: number;
  energy_amount: number;
  session_fee: number;
  idle_min: number;
  idle_amount: number;
  total: number;
  currency: string;
  computed_at: string;
};

export type ReceiptSession = {
  id: string;
  reference: string;
  state: string;
  started_at: string;
  ended_at: string | null;
  stop_reason: string | null;
  site_id: string;
  /** The car's own reading at both ends, when the charger reported it. Null
   *  until the gateway mirrors meter values, so every screen that reads these
   *  must cope with not knowing. */
  soc_start: number | null;
  soc_end: number | null;
  vehicle_id: string | null;
};

export function useReceipt(sessionId: string | undefined) {
  const [session, setSession] = useState<ReceiptSession | null>(null);
  const [charges, setCharges] = useState<Charges | null>(null);
  const [lines, setLines] = useState<ChargeLine[]>([]);
  const [siteName, setSiteName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setError(null);

    const [s, c, l] = await Promise.all([
      supabase
        .from('sessions')
        .select('id, reference, state, started_at, ended_at, stop_reason, site_id, soc_start, soc_end, vehicle_id')
        .eq('id', sessionId)
        .maybeSingle<ReceiptSession>(),
      supabase
        .from('session_charges')
        .select('*')
        .eq('session_id', sessionId)
        .maybeSingle<Charges>(),
      supabase
        .from('v_session_charge_lines')
        .select('*')
        .eq('session_id', sessionId)
        .order('line_no'),
    ]);

    const failed = s.error ?? c.error ?? l.error;
    if (failed) {
      setLoading(false);
      setError(failed.message);
      return;
    }

    setSession(s.data ?? null);
    setCharges(c.data ?? null);
    setLines((l.data ?? []) as ChargeLine[]);

    if (s.data) {
      const { data: site } = await supabase
        .from('v_sites_public')
        .select('name')
        .eq('site_id', s.data.site_id)
        .maybeSingle<{ name: string | null }>();
      setSiteName(site?.name ?? null);
    }

    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { session, charges, lines, siteName, loading, error, reload: load };
}
