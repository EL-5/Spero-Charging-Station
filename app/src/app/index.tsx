import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { useTokens } from '@/hooks/use-theme';
import { useDriver } from '@/hooks/use-driver';
import { useAuth } from '@/lib/auth';

export default function Index() {
  const { session, ready } = useAuth();
  const { driver, loading: driverLoading } = useDriver();
  const t = useTokens();

  // Hold on paper until the stored session has been read, so a signed-in
  // driver never sees the sign-in screen flash past.
  if (!ready) return <View style={{ flex: 1, backgroundColor: t.paper }} />;
  if (!session) return <Redirect href="/sign-in" />;

  // Signed in but we have nothing to call them: finish the account first.
  if (driverLoading) return <View style={{ flex: 1, backgroundColor: t.paper }} />;
  if (driver && !driver.first_name) return <Redirect href="/profile" />;

  return <Redirect href="/home" />;
}
