import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentProps } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiProvider } from '../src/api/ApiProvider';
import { initAppCheck } from '../src/appcheck/appCheck';
import { getAppConfig } from '../src/config/env';
import { colors } from '../src/theme/colors';

// A failed setup surfaces through getAppCheckToken as the "Can't verify this app" card.
initAppCheck(getAppConfig()).catch(() => undefined);

const formSheet: ComponentProps<typeof Stack.Screen>['options'] = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  sheetAllowedDetents: [1],
};

export default function RootLayout() {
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
          <Stack.Screen name="settings" options={formSheet} />
          <Stack.Screen name="commute/[id]" options={formSheet} />
        </Stack>
      </ApiProvider>
    </SafeAreaProvider>
  );
}
