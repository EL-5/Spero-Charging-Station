/**
 * The charge limit, which lives in one place and is read everywhere.
 *
 * It is `drivers.charge_limit_pct`, so the session screen and the garage write
 * the same value and home's datum, the arrival clock and the countdown all
 * move with it. The screen holds the figure while a finger is on the slider
 * and writes it down when the finger lifts — a round trip per step would make
 * the control feel stuck.
 */
import { useCallback, useEffect, useState } from 'react';

import { useDriver } from '@/hooks/use-driver';
import { supabase } from '@/lib/supabase';

export function useChargeLimit() {
  const { driver, reload } = useDriver();
  const [local, setLocal] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // Follow the database until the driver touches the control.
  useEffect(() => {
    if (driver && local == null) setLocal(driver.charge_limit_pct);
  }, [driver, local]);

  const commit = useCallback(
    async (next: number) => {
      if (!driver) return;
      setProblem(null);
      const { error } = await supabase
        .from('drivers')
        .update({ charge_limit_pct: next })
        .eq('id', driver.id);
      if (error) {
        setProblem(error.message);
        setLocal(driver.charge_limit_pct); // put it back where the database has it
        return;
      }
      await reload();
    },
    [driver, reload],
  );

  return {
    limit: local ?? driver?.charge_limit_pct ?? 80,
    setLimit: setLocal,
    commit,
    problem,
  };
}
