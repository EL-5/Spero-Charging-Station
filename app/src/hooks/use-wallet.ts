/**
 * The wallet and its ledger.
 *
 * `wallet_movements` is append-only and is the single source of truth for a
 * balance — `v_wallet_proof` exists precisely so the balance can be
 * reconstructed from it and checked. The app never computes a balance by
 * summing movements; it reads the balance and shows the movements beside it,
 * which is how a disagreement would become visible rather than hidden.
 */
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export type Movement = {
  id: number;
  kind: string;
  /** The ledger records the two directions separately and never a signed
   *  amount, so a credit and a debit can never be confused for each other. */
  amount_in: number;
  amount_out: number;
  balance_after: number | null;
  memo: string | null;
  occurred_at: string;
  session_id: string | null;
};

export function useWallet() {
  const { session, ready } = useAuth();
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    const { data, error: e } = await supabase
      .from('wallet_movements')
      .select('*')
      .order('occurred_at', { ascending: false })
      .limit(50);

    setLoading(false);
    if (e) {
      setError(e.message);
      return;
    }
    setMovements((data ?? []) as unknown as Movement[]);
  }, [session]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  return { movements, loading, error, reload: load };
}
