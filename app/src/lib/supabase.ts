/**
 * The one client. Typed against the live schema — src/lib/database.types.ts is
 * generated from project dokfpgixjmjytqikpzhj, so a column that does not exist
 * is a compile error rather than an undefined at runtime.
 *
 * The publishable key is scoped by row-level security (migration 0002, 34
 * policies over 20 tables). The service-role key never comes near this bundle.
 */
import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY are not set. ' +
      'Copy .env.example to .env.',
  );
}

export const supabase = createClient<Database>(url, key, {
  auth: {
    // On web the browser's own storage is correct; AsyncStorage there is a
    // localStorage shim that fights the SSR pass.
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// Without this a token quietly expires while the app sits in the background and
// the driver's next tap fails for no visible reason.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
