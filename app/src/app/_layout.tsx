import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAppFonts } from '@/hooks/use-app-fonts';
import { useScheme, useTokens } from '@/hooks/use-theme';
import { AppearanceProvider } from '@/lib/appearance';
import { AuthProvider } from '@/lib/auth';

export default function RootLayout() {
  /* The stock has to be settled above everything that reads a colour, which
     is why this file is two components rather than one. */
  return (
    <AppearanceProvider>
      <App />
    </AppearanceProvider>
  );
}

function App() {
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
