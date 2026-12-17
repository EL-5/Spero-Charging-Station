/**
 * Notices, and the saved stations. Both are the driver's own and nobody else's
 * — migration 0009 scopes them with auth_driver_id().
 */
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export type Notice = {
  id: string;
  kind: 'charge' | 'money' | 'estate' | 'account';
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
  session_id: string | null;
  site_id: string | null;
};

export function useNotices() {
  const { session, ready } = useAuth();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: e } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    setLoading(false);
    if (e) {
      setError(e.message);
      return;
    }
    setNotices((data ?? []) as Notice[]);
  }, [session]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  const markRead = useCallback(
    async (id: string) => {
      await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
      await load();
    },
    [load],
  );

  const unread = notices.filter((n) => !n.read_at).length;

  return { notices, unread, loading, error, reload: load, markRead };
}

export function useFavourites() {
  const { session, ready } = useAuth();
  const [siteIds, setSiteIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!session) {
      setLoading(false);
      return;
    }
    const { data } = await supabase.from('driver_favourites').select('site_id');
    setSiteIds((data ?? []).map((r) => r.site_id));
    setLoading(false);
  }, [session]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  const toggle = useCallback(
    async (siteId: string) => {
      const { data: driver } = await supabase.from('drivers').select('id').maybeSingle();
      if (!driver) return;
      if (siteIds.includes(siteId)) {
        await supabase
          .from('driver_favourites')
          .delete()
          .eq('site_id', siteId)
          .eq('driver_id', driver.id);
      } else {
        await supabase.from('driver_favourites').insert({ driver_id: driver.id, site_id: siteId });
      }
      await load();
    },
    [siteIds, load],
  );

  return { siteIds, loading, reload: load, toggle };
}
