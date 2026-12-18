import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { ApiContext } from '@/hooks/useApi';
import { useSnapshotStore } from '@/stores/snapshotStore';
import { getAppCheckToken } from '@/services/app-check/appCheck';
import { getAppConfig } from '@/config/runtimeConfig';
import { createApiClient } from '@/services/api/client';
import { createQueryClient } from '@/config/queryClient';

export function ApiProvider({ children }: PropsWithChildren) {
  const [api] = useState(() =>
    createApiClient({
      baseUrl: getAppConfig().apiBaseUrl,
      getAppCheckToken,
      onSnapshot: useSnapshotStore.getState().record,
    }),
  );
  const [queryClient] = useState(createQueryClient);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      focusManager.setFocused(status === 'active');
    });
    return () => subscription.remove();
  }, []);

  return (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ApiContext.Provider>
  );
}
