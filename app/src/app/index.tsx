import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { useTokens } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';

export default function Index() {
  const { session, ready } = useAuth();
  const t = useTokens();

  // Hold on paper until the stored session has been read, so a signed-in
  // driver never sees the sign-in screen flash past.
  if (!ready) return <View style={{ flex: 1, backgroundColor: t.paper }} />;

  return <Redirect href={session ? '/home' : '/sign-in'} />;
}
