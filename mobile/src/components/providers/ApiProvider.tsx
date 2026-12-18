import { ApiContext } from '@/hooks/useApi';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type PropsWithChildren } from 'react';
import { getAppCheckToken } from '@/services/app-check/appCheck';
import { getAppConfig } from '@/config/runtimeConfig';
import { createApiClient } from '@/services/api/client';
import { createQueryClient, watchAppFocus } from '@/services/api/queryClient';

export function ApiProvider({ children }: PropsWithChildren) {
  const [api] = useState(() =>
    createApiClient({ baseUrl: getAppConfig().apiBaseUrl, getAppCheckToken }),
  );
  const [queryClient] = useState(createQueryClient);

  useEffect(watchAppFocus, []);

  return (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ApiContext.Provider>
  );
}
