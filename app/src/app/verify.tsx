import { useLocalSearchParams } from 'expo-router';

import { Verify } from '@/screens/verify';

export default function VerifyRoute() {
  const { msisdn } = useLocalSearchParams<{ msisdn: string }>();
  return <Verify msisdn={msisdn ?? ''} />;
}
