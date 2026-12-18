import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { getAppCheckToken } from '@/lib/app-check/appCheck';
import { getAppConfig } from '@/lib/config/env';
import { createApiClient, type ApiClient } from './client';
import { createQueryClient, watchAppFocus } from './queryClient';

const ApiContext = createContext<ApiClient | null>(null);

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

export function useApi(): ApiClient {
  const api = useContext(ApiContext);
  if (!api) {
    throw new Error('useApi must be used inside ApiProvider');
  }
  return api;
}
