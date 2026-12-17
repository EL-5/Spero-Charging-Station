/**
 * The garage, and the catalogue behind it.
 *
 * Every bay in the estate is CCS2. A car that is CHAdeMO or AC-only cannot
 * charge here at all, and the driver has to be told that when they pick it —
 * not when they are standing at a bay with a cable that does not fit.
 */
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth';
import type { Standard } from '@/lib/enums';
import { supabase } from '@/lib/supabase';

export type CatalogueCar = {
  id: string;
  make: string;
  model: string;
  standard: Standard;
  usable_kwh: number;
  km_per_kwh: number;
};

export type Vehicle = {
  id: string;
  make: string;
  model: string;
  nickname: string | null;
  plate: string | null;
  standard: Standard;
  usable_kwh: number;
  km_per_kwh: number;
  is_default: boolean;
};

/** What the estate's bays actually are. Not a guess — see migration 0001. */
export const ESTATE_STANDARD: Standard = 'CCS2';

export function fitsTheEstate(standard: Standard | string | null | undefined): boolean {
  return standard === ESTATE_STANDARD;
}

export function useGarage() {
  const { session, ready } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [catalogue, setCatalogue] = useState<CatalogueCar[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [mine, cat] = await Promise.all([
      session
        ? supabase
            .from('vehicles')
            .select('id, make, model, nickname, plate, standard, usable_kwh, km_per_kwh, is_default')
            .order('is_default', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('vehicle_catalogue')
        .select('id, make, model, standard, usable_kwh, km_per_kwh')
        .order('make')
        .order('model'),
    ]);

    setLoading(false);
    const failed = mine.error ?? cat.error;
    if (failed) {
      setError(failed.message);
      return;
    }
    setVehicles((mine.data ?? []) as Vehicle[]);
    setCatalogue((cat.data ?? []) as CatalogueCar[]);
  }, [session]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  /** Add a car from the catalogue. The first one a driver adds is the default. */
  const add = useCallback(
    async (car: CatalogueCar, plate: string | null) => {
      const { data: driver } = await supabase.from('drivers').select('id').maybeSingle();
      if (!driver) return 'No driver account to add a car to.';

      const { error: e } = await supabase.from('vehicles').insert({
        driver_id: driver.id,
        catalogue_id: car.id,
        make: car.make,
        model: car.model,
        standard: car.standard,
        usable_kwh: car.usable_kwh,
        km_per_kwh: car.km_per_kwh,
        plate: plate && plate.trim() ? plate.trim().toUpperCase() : null,
        is_default: vehicles.length === 0,
      });

      if (e) return e.message;
      await load();
      return null;
    },
    [vehicles.length, load],
  );

  return { vehicles, catalogue, loading, error, reload: load, add };
}
