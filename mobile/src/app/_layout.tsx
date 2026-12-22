import '../../global.css';
import '@/theme/interop';
import { isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Stack, type NativeStackNavigationOptions } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryProvider } from '@/components/providers/QueryProvider';
import { getAppCheckToken, initAppCheck } from '@/services/app-check/appCheck';
import { getAppConfig } from '@/config/runtimeConfig';
import { useLocationTracking } from '@/hooks/useLocationTracking';
import { useTripResume } from '@/hooks/useTripResume';
import { colors } from '@/theme/colors';

// A failed setup surfaces through getAppCheckToken as the "Can't verify this app" card.
initAppCheck(getAppConfig())
  .then(() => getAppCheckToken())
  .catch(() => undefined);

const formSheet: NativeStackNavigationOptions = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  sheetAllowedDetents: [1],
  // iOS draws the sheet in glass only when the content doesn't cover it.
  ...(isGlassEffectAPIAvailable() ? { contentStyle: { backgroundColor: 'transparent' } } : {}),
};

// The first-launch card floats over the live map.
const overMap: NativeStackNavigationOptions = {
  presentation: 'transparentModal',
  animation: 'fade',
  contentStyle: { backgroundColor: 'transparent' },
};

const fullScreen: NativeStackNavigationOptions = {
  presentation: 'fullScreenModal',
  // A fade leaves this modal visible but not tappable on iOS, so result rows do nothing.
  animation: 'slide_from_bottom',
};

const fitSheet: NativeStackNavigationOptions = {
  ...formSheet,
  sheetAllowedDetents: 'fitToContents',
};

export default function RootLayout() {
  useLocationTracking();
  useTripResume();
  return (
    <SafeAreaProvider>
      <QueryProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.mapBase },
          }}
        >
          {/* The base map is a card; the explicit presentation keeps it out of the modal group under the welcome overlay. */}
          <Stack.Screen name="(map)" options={{ presentation: 'card' }} />
          <Stack.Screen name="welcome" options={overMap} />
          <Stack.Screen name="search" options={fullScreen} />
          <Stack.Screen name="plan" options={fullScreen} />
          <Stack.Screen name="settings" options={formSheet} />
          <Stack.Screen name="commute/[id]" options={formSheet} />
          <Stack.Screen name="save-commute" options={fitSheet} />
        </Stack>
      </QueryProvider>
    </SafeAreaProvider>
  );
}
