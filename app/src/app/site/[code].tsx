import { useLocalSearchParams } from 'expo-router';

import { Site } from '@/screens/site';

export default function SiteRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Site code={code} />;
}
