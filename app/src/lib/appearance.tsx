import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

import type { Scheme } from '@/theme';

/**
 * WHICH STOCK THE PRODUCT IS PRINTED ON.
 *
 * Three options, because three options are what this needs: follow the phone,
 * or pin it to one. A charger forecourt at midday and a basement car park at
 * 21:00 are different rooms, and a driver who wants the paper stock in one of
 * them should not have to change a system setting to get it.
 *
 * The choice is a per-phone preference, not an account setting. It never goes
 * to the database: it describes a screen, not a driver, and the same person's
 * tablet may reasonably want the other answer.
 */

export type Appearance = 'system' | 'paper' | 'night';

const KEY = 'spero.appearance';

type Value = {
  /** What the driver chose. */
  mode: Appearance;
  /** What that resolves to right now. */
  scheme: Scheme;
  set: (m: Appearance) => void;
};

const AppearanceContext = createContext<Value | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const phone = useColorScheme() === 'dark' ? 'night' : 'paper';
  /* PAPER LEADS, AND IT IS NOT THE PHONE'S DECISION TO MAKE.
     This defaulted to 'system', so a driver whose phone is in dark mode met
     SPERO on night stock the first time they ever opened it — and night is the
     secondary stock. The design system is explicit about why paper is the
     default: the app is read outdoors in Accra and the default state is
     daylight. A product whose whole idea is a printed board should open as a
     printed board.

     'system' remains one of the three choices and still follows the phone for
     anyone who picks it. It is simply no longer what we choose on their
     behalf before they have seen the thing. */
  const [mode, setMode] = useState<Appearance>('paper');

  /* Read once at launch. Until it arrives the phone's own answer stands, which
     is the right guess and avoids a flash of the wrong stock. */
  useEffect(() => {
    let live = true;
    void AsyncStorage.getItem(KEY)
      .then((v) => {
        if (live && (v === 'system' || v === 'paper' || v === 'night')) setMode(v);
      })
      .catch(() => {
        /* storage that cannot be read is the same as no preference */
      });
    return () => {
      live = false;
    };
  }, []);

  const set = useCallback((m: Appearance) => {
    setMode(m);
    void AsyncStorage.setItem(KEY, m).catch(() => {
      /* the screen has already changed; a preference that fails to persist is
         worth less than the change the driver just asked for, and will be
         asked for again next launch */
    });
  }, []);

  const value = useMemo<Value>(
    () => ({ mode, scheme: mode === 'system' ? phone : mode, set }),
    [mode, phone, set],
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

/** The whole setting. Only the appearance screen needs this much. */
export function useAppearance(): Value {
  const v = useContext(AppearanceContext);
  if (v) return v;
  /* Outside the provider — a test, or a screen rendered in isolation — the
     phone's own answer is the honest fallback rather than a thrown error. */
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const phone: Scheme = useColorScheme() === 'dark' ? 'night' : 'paper';
  return { mode: 'system', scheme: phone, set: () => {} };
}

/** How the words read on a row that shows the current setting. */
export function appearanceWords(mode: Appearance, scheme: Scheme): string {
  if (mode === 'system') return scheme === 'night' ? 'Night · follows your phone' : 'Paper · follows your phone';
  return mode === 'night' ? 'Night · always' : 'Paper · always';
}
