/**
 * The colour law, as code.
 *
 * Direction D allows at most ONE orange field per screen: the single thing the
 * driver came here to do. On a screen that carries one, every money figure,
 * charge datum and setpoint numeral is demoted to ink — otherwise two different
 * things both read as "live" and the one that matters stops standing out.
 *
 * In the HTML prototype that was a `.has-act` class on the screen and a block
 * of CSS. Here it is a declaration plus a check: a screen states `act`, which
 * resolves figure colour synchronously on the first frame, and any painted field
 * painted on a screen that did not declare it throws in development. So the
 * rule is enforced, not remembered.
 */
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

import { useTokens } from '@/hooks/use-theme';

type ActScopeValue = {
  /** This screen carries an orange field. */
  declared: boolean;
  claim: (id: string) => void;
  release: (id: string) => void;
};

const ActContext = createContext<ActScopeValue>({
  declared: false,
  claim: () => {},
  release: () => {},
});

/**
 * Wraps one screen. Pass `act` when the screen paints an orange field.
 */
export function ActScope({ act = false, children }: { act?: boolean; children: ReactNode }) {
  const claimed = useRef<Set<string>>(new Set());

  const value = useMemo<ActScopeValue>(
    () => ({
      declared: act,
      claim: (id) => {
        claimed.current.add(id);
        if (!__DEV__) return;
        if (!act) {
          throw new Error(
            'A screen painted an orange field without declaring `act`. Money and ' +
              'data figures on it would still read as live. Put `act` on its ActScope.',
          );
        }
        if (claimed.current.size > 1) {
          throw new Error(
            `Two orange fields on one screen (${claimed.current.size}). Direction D ` +
              'allows exactly one — decide which is the act and make the other ink.',
          );
        }
      },
      release: (id) => {
        claimed.current.delete(id);
      },
    }),
    [act],
  );

  return <ActContext.Provider value={value}>{children}</ActContext.Provider>;
}

/** Called by anything that paints an orange field, so the guard can see it. */
export function useClaimAct(): void {
  const id = useId();
  const { claim, release } = useContext(ActContext);
  useEffect(() => {
    claim(id);
    return () => release(id);
  }, [claim, release, id]);
}

export function useHasAct(): boolean {
  return useContext(ActContext).declared;
}

/**
 * The ink for a figure that would otherwise be orange. One call, so no screen
 * has to know the rule.
 */
export function useFigureInk(): string {
  const t = useTokens();
  return useHasAct() ? t.ink : t.money;
}
