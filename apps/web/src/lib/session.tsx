import { clearWidgets } from './homeWidget';
import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicUser } from '@catetin/core';
import { api, setUnauthorizedHandler, tokenStore, type SpaceListItem } from './api';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15_000, refetchOnWindowFocus: false } },
});

interface Session {
  user: PublicUser;
  spaces: SpaceListItem[];
  space: SpaceListItem;
  setSpaceId(id: string): void;
  logout(): void;
}
const Ctx = createContext<Session | null>(null);
export const useSession = (): Session => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
};

const SPACE_KEY = 'catetin.space';

/** Loads the signed-in user + their spaces and tracks the active space. */
export function SessionProvider({ children, onLoggedOut, loading, signedOut }: {
  children: ReactNode; onLoggedOut(): void; loading: ReactNode; signedOut: ReactNode;
}) {
  const qc = useQueryClient();
  const [hasToken, setHasToken] = useState(() => !!tokenStore.get());
  const [spaceId, setSpaceIdState] = useState(() => localStorage.getItem(SPACE_KEY));

  const logout = useCallback(() => {
    tokenStore.clear();
    clearWidgets(); // the home screen must not keep showing this person's numbers
    setHasToken(false);
    qc.clear();
    onLoggedOut();
  }, [qc, onLoggedOut]);
  useEffect(() => setUnauthorizedHandler(logout), [logout]);

  const me = useQuery({ queryKey: ['me'], queryFn: api.me, enabled: hasToken });
  const spaces = useQuery({ queryKey: ['spaces'], queryFn: api.spaces, enabled: hasToken });

  const value = useMemo<Session | null>(() => {
    if (!me.data || !spaces.data || spaces.data.spaces.length === 0) return null;
    const list = spaces.data.spaces;
    const space = list.find((x) => x.id === spaceId) ?? list[0]!;
    return {
      user: me.data.user, spaces: list, space, logout,
      setSpaceId: (id) => { localStorage.setItem(SPACE_KEY, id); setSpaceIdState(id); },
    };
  }, [me.data, spaces.data, spaceId, logout]);

  if (!hasToken) return <>{signedOut}</>;
  if (!value) return <>{loading}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Called after login/register so the provider re-reads the token. */
export function startSession(token: string) {
  tokenStore.set(token);
  window.location.assign('/');
}
