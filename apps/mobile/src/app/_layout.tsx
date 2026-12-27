import { loadPreferences } from '@/services/preferences';
import { monitorConnection } from '@/services/connection';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { ActionButton } from '@/components/ActionButton';
import { EmptyState, Loading, ui } from '@/components/Wayfinder';
import { useTripStore } from '@/store/tripStore';
import { colors } from '@/theme/tokens';

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.canvas, primary: colors.primary },
};

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    JakartaBold: require('@/assets/fonts/PlusJakartaSans-Bold.ttf'),
    JakartaSemi: require('@/assets/fonts/PlusJakartaSans-SemiBold.ttf'),
    InterRegular: require('@/assets/fonts/Inter-Regular.ttf'),
    InterMedium: require('@/assets/fonts/Inter-Medium.ttf'),
  });
  const hydrate = useTripStore((s) => s.hydrate);
  const status = useTripStore((s) => s.status);
  const libraryError = useTripStore((s) => s.error);
  useEffect(() => {
    void loadPreferences().catch(() => {});
    void hydrate();
    return monitorConnection();
  }, [hydrate]);
  if (status === 'error')
    return (
      <View style={[ui.page, { justifyContent: 'center', padding: 24 }]}>
        <EmptyState
          icon="luggage"
          title="Can’t open your trips"
          detail={libraryError ?? "Your saved trips couldn’t be loaded. Try again without clearing app data."}
        >
          <ActionButton label="Try again" onPress={hydrate} />
        </EmptyState>
      </View>
    );
  if ((!loaded && !fontError) || status !== 'ready') return <Loading />;
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          statusBarStyle: 'dark',
          contentStyle: { backgroundColor: colors.canvas },
        }}
      />
    </ThemeProvider>
  );
}
