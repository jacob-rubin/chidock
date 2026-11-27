import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiProvider } from '../src/api/ApiProvider';
import { initAppCheck } from '../src/appcheck/appCheck';
import { getAppConfig } from '../src/config/env';
import { colors } from '../src/theme/colors';

// A failed setup surfaces through getAppCheckToken as the "Can't verify this app" card.
initAppCheck(getAppConfig()).catch(() => undefined);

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
        />
      </ApiProvider>
    </SafeAreaProvider>
  );
}
