import { createContext, useContext, type ReactNode } from 'react';
import { storeApi } from '../api/store';
import type { StoreData } from '../api/types';
import { useAsync } from '../lib/useAsync';

interface StoreCtx { store: StoreData | null; loading: boolean; error: Error | null; reload: () => void }
const Ctx = createContext<StoreCtx>({ store: null, loading: true, error: null, reload: () => {} });

export function StoreProvider({ children }: { children: ReactNode }) {
  const { data, loading, error, reload } = useAsync(() => storeApi.store(), []);
  return <Ctx.Provider value={{ store: data, loading, error, reload }}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
