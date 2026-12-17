/**
 * Who is signed in. One subscription for the whole app — every screen reads it
 * rather than calling getSession() and racing.
 */
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';

type AuthState = {
  session: Session | null;
  /** False until we know, so no screen flashes "signed out" at a signed-in driver. */
  ready: boolean;
};

const AuthContext = createContext<AuthState>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, ready: false });

  useEffect(() => {
    let live = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (live) setState({ session: data.session, ready: true });
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (live) setState({ session, ready: true });
    });

    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
