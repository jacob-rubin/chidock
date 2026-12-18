import '../../global.css';
import '@/theme/interop';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentProps } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiProvider } from '@/components/providers/ApiProvider';
import { initAppCheck } from '@/services/app-check/appCheck';
import { getAppConfig } from '@/config/runtimeConfig';
import { useLocationTracking } from '@/hooks/useLocationTracking';
import { colors } from '@/theme/colors';

// A failed setup surfaces through getAppCheckToken as the "Can't verify this app" card.
initAppCheck(getAppConfig()).catch(() => undefined);

type ScreenOptions = ComponentProps<typeof Stack.Screen>['options'];

const formSheet: ScreenOptions = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  sheetAllowedDetents: [1],
};

// The first-launch card floats over the live map.
const overMap: ScreenOptions = {
  presentation: 'transparentModal',
  animation: 'fade',
  contentStyle: { backgroundColor: 'transparent' },
};

const fullScreen: ScreenOptions = { presentation: 'fullScreenModal', animation: 'fade' };

const fitSheet: ScreenOptions = { ...formSheet, sheetAllowedDetents: 'fitToContents' };

export default function RootLayout() {
  useLocationTracking();
  return (
    <SafeAreaProvider>
      <ApiProvider>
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
      </ApiProvider>
    </SafeAreaProvider>
  );
}
