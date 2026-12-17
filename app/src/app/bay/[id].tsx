import { useLocalSearchParams } from 'expo-router';

import { Bay } from '@/screens/bay';

export default function BayRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Bay bayId={id} />;
}
