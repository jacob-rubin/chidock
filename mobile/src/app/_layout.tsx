import '../../global.css';
import '@/theme/interop';
import { Stack, type NativeStackNavigationOptions } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryProvider } from '@/components/providers/QueryProvider';
import { initAppCheck } from '@/services/app-check/appCheck';
import { getAppConfig } from '@/config/runtimeConfig';
import { useLocationTracking } from '@/hooks/useLocationTracking';
import { useTripResume } from '@/hooks/useTripResume';
import { colors } from '@/theme/colors';

// A failed setup surfaces through getAppCheckToken as the "Can't verify this app" card.
initAppCheck(getAppConfig()).catch(() => undefined);

const formSheet: NativeStackNavigationOptions = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  sheetAllowedDetents: [1],
};

// The first-launch card floats over the live map.
const overMap: NativeStackNavigationOptions = {
  presentation: 'transparentModal',
  animation: 'fade',
  contentStyle: { backgroundColor: 'transparent' },
};

const fullScreen: NativeStackNavigationOptions = {
  presentation: 'fullScreenModal',
  animation: 'fade',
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
          <Stack.Screen name="(map)" />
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
