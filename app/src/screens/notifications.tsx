import { router } from 'expo-router';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { Group, GroupHead, ListRow, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { NavBar } from '@/components/chrome';
import type { IconName } from '@/components/icon';
import { Screen } from '@/components/screen';
import { Label, Words } from '@/components/type';
import { useNotices, type Notice } from '@/hooks/use-notices';
import { useTokens } from '@/hooks/use-theme';
import { space } from '@/theme';

const ICON: Record<Notice['kind'], IconName> = {
  charge: 'bolt',
  money: 'card',
  estate: 'alert',
  account: 'user',
};

function ago(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return new Date(iso).toLocaleDateString('en-GH', { day: 'numeric', month: 'short' });
}

/**
 * 15 · NOTIFICATIONS.
 *
 * Nothing in the app writes one — notices are raised by the system, so the
 * policy grants select and update and no insert at all. A driver can mark one
 * read and nothing else.
 */
export function Notifications() {
  const t = useTokens();
  const { notices, unread, loading, error, reload, markRead } = useNotices();

  return (
    <Screen
      head={<NavBar title="Notifications" onBack={() => router.back()} />}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
    >
      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}

      <GroupHead
        title={unread > 0 ? `${unread} unread` : 'All read'}
        right={<Label variant="lab">{`${notices.length}`}</Label>}
      />
      <Group>
        {notices.map((n) => (
          <ListRow
            key={n.id}
            icon={ICON[n.kind]}
            title={n.title}
            sub={`${ago(n.created_at)} · ${n.body}`}
            onPress={() => {
              if (!n.read_at) void markRead(n.id);
              if (n.session_id) router.push({ pathname: '/receipt/[id]', params: { id: n.session_id } });
            }}
            right={
              n.read_at ? undefined : <View style={[styles.dot, { backgroundColor: t.ink }]} />
            }
          />
        ))}
      </Group>

      {!loading && notices.length === 0 ? (
        <Words variant="note" style={styles.gap}>
          Nothing to report.
        </Words>
      ) : null}

      <View style={styles.gap}>
        <Tip icon="info">
          SPERO only sends a notice when something happened to your charge, your money or a station
          you use. There is nothing to turn off here because there is nothing else sent.
        </Tip>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { marginTop: space['5'] },
  dot: { width: 8, height: 8 },
});
