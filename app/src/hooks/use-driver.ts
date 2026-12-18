/**
 * The signed-in driver and their wallet. Both are read under row-level
 * security: `auth_driver_id()` is what makes the row visible, so there is no
 * client-side filter to get wrong.
 */
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

type Driver = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  msisdn: string;
  ocpp_id_tag: string;
  /** The setpoint the graduated scale draws its datum at. */
  charge_limit_pct: number;
};
type Wallet = { balance: number; reserved: number; state: string };

type State = {
  driver: Driver | null;
  wallet: Wallet | null;
  loading: boolean;
  error: string | null;
};

export function useDriver() {
  const { session, ready } = useAuth();
  const [state, setState] = useState<State>({
    driver: null,
    wallet: null,
    loading: true,
    error: null,
  });

  const load = useCallback(async () => {
    if (!session) {
      setState({ driver: null, wallet: null, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));

    const { data: driver, error: dErr } = await supabase
      .from('drivers')
      .select('id, first_name, last_name, email, msisdn, ocpp_id_tag, charge_limit_pct')
      .maybeSingle<Driver>();

    if (dErr) {
      setState({ driver: null, wallet: null, loading: false, error: dErr.message });
      return;
    }
    if (!driver) {
      // Signed in, but no driver row yet — profile setup, not an error.
      setState({ driver: null, wallet: null, loading: false, error: null });
      return;
    }

    const { data: wallet, error: wErr } = await supabase
      .from('wallets')
      .select('balance, reserved, state')
      .eq('driver_id', driver.id)
      .maybeSingle<Wallet>();

    setState({
      driver,
      wallet: wallet ?? null,
      loading: false,
      error: wErr?.message ?? null,
    });
  }, [session]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  return { ...state, reload: load };
}
