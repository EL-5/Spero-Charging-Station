import { Flag } from '@/components/bits';

/**
 * The estate's own public states, as a flag. The words are the database's —
 * v_bays_public.public_state — so the app never invents a status the estate
 * does not have.
 */
const BAY: Record<string, { kind: 'ok' | 'warn' | 'off' | 'bad'; word: string }> = {
  free: { kind: 'ok', word: 'Free' },
  in_use: { kind: 'warn', word: 'In use' },
  faulted: { kind: 'bad', word: 'Fault' },
  offline: { kind: 'off', word: 'Not answering' },
  closed: { kind: 'off', word: 'Closed' },
  unpublished: { kind: 'off', word: 'Not open yet' },
  retired: { kind: 'off', word: 'Retired' },
};

export function BayFlag({ state }: { state: string | null }) {
  const f = BAY[state ?? 'closed'] ?? { kind: 'off' as const, word: state ?? '—' };
  return <Flag kind={f.kind}>{f.word}</Flag>;
}
