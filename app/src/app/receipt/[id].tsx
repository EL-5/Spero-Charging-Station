import { useLocalSearchParams } from 'expo-router';

import { Receipt } from '@/screens/receipt';

export default function ReceiptRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Receipt sessionId={id} />;
}
