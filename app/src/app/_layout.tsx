import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAppFonts } from '@/hooks/use-app-fonts';
import { useScheme, useTokens } from '@/hooks/use-theme';
import { AuthProvider } from '@/lib/auth';

export default function RootLayout() {
  const [fontsReady] = useAppFonts();
  const scheme = useScheme();
  const t = useTokens();

  // Paper, not white. A white flash before the ground paints is the first
  // thing a driver sees, and it is the wrong colour.
  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: t.paper }} />;

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style={scheme === 'night' ? 'light' : 'dark'} />
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.paper } }}
        />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
