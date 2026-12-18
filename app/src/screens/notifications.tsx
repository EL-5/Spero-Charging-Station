import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { Chip, ChipRow, Group, GroupHead, ListRow, Tip } from '@/components/bits';
import { Button } from '@/components/button';
import { NavBar, TabBar } from '@/components/chrome';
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

type Filter = 'all' | 'charge' | 'money' | 'estate';

function ago(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h`;
  return new Date(iso).toLocaleDateString('en-GH', { day: 'numeric', month: 'short' });
}

/**
 * 15 · NOTIFICATIONS — what happened while I was not looking.
 *
 * Three kinds of thing and no fourth: my charge, my money, the network.
 *
 * The unread mark is an INK square, not a green dot — green already means
 * ready in this product, and a green dot here would read as "this is live"
 * rather than "you have not seen it".
 *
 * A notice's second line is a sentence, so it is the one list row in the set
 * set in Archivo rather than in tracked mono.
 */
export function Notifications() {
  const t = useTokens();
  const { notices, unread, loading, error, reload, markRead } = useNotices();
  const [filter, setFilter] = useState<Filter>('all');

  const shown = notices.filter((n) => filter === 'all' || n.kind === filter);

  async function markAll() {
    for (const n of notices.filter((x) => !x.read_at)) {
      await markRead(n.id);
    }
  }

  return (
    <Screen
      head={
        <NavBar
          title="Notifications"
          onBack={() => router.back()}
          right={
            unread > 0 ? <Button label="Mark all read" tone="quiet" onPress={markAll} /> : undefined
          }
        />
      }
      tabs={<TabBar />}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
    >
      <ChipRow>
        <Chip label="All" on={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label="Charging" on={filter === 'charge'} onPress={() => setFilter('charge')} />
        <Chip label="Money" on={filter === 'money'} onPress={() => setFilter('money')} />
        <Chip label="Network" on={filter === 'estate'} onPress={() => setFilter('estate')} />
      </ChipRow>

      {error ? (
        <View style={styles.gap}>
          <Tip kind="bad" icon="alert">
            {error}
          </Tip>
        </View>
      ) : null}

      {shown.length === 0 && !loading ? (
        <View style={styles.empty}>
          <Words variant="h2">Nothing new</Words>
          <Words variant="body" style={styles.centre}>
            We tell you when a charge starts, when it finishes, and when money moves.
          </Words>
        </View>
      ) : (
        <>
          <GroupHead
            title="Newest first"
            right={<Label variant="lab">{`${unread} unread`}</Label>}
          />
          <Group>
            {shown.map((n) => (
              <ListRow
                key={n.id}
                icon={ICON[n.kind]}
                title={n.title}
                body={n.body}
                onPress={() => {
                  if (!n.read_at) void markRead(n.id);
                  if (n.session_id) {
                    router.push({ pathname: '/receipt/[id]', params: { id: n.session_id } });
                  } else if (n.kind === 'money') {
                    router.push('/wallet');
                  }
                }}
                right={
                  <View style={styles.right}>
                    <Label variant="lab_sm">{ago(n.created_at)}</Label>
                    {n.read_at ? null : (
                      <View style={[styles.unread, { backgroundColor: t.ink }]} />
                    )}
                  </View>
                }
              />
            ))}
          </Group>
          <Words variant="note" style={styles.foot}>
            Notifications older than 30 days are removed.
          </Words>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space['3'], marginTop: space['12'] },
  centre: { textAlign: 'center' },
  right: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  unread: { width: 8, height: 8 },
  gap: { marginTop: space['5'] },
  foot: { marginTop: space['6'], textAlign: 'center' },
});
