import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { haptic } from './tg';
import { setCurrencySymbols } from './format';
import type { Dicts, Load, Me } from './types';

type Store = {
  me: Me | null;
  dicts: Dicts;
  reloadDicts: () => Promise<void>;
  meError: string | null;
  savedIds: Set<number>;
  toggleSave: (id: number) => Promise<void>;
  lastRegion: { id: number; name: string; country: string } | null;
  setLastRegion: (r: { id: number; name: string; country: string }) => void;
};

const Ctx = createContext<Store>(null as unknown as Store);
export const useStore = () => useContext(Ctx);

const LS_KEY = 'lastRegion';
const EMPTY_DICTS: Dicts = {
  truck: [], cargo: [], payment: [], currency: [{ id: 0, name: '$', code: 'USD' }],
  settings: { contactPhone: '', contactTg: '', defaultExpireDays: 2, channelPostDefault: true },
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [meError, setMeError] = useState<string | null>(null);
  const [dicts, setDicts] = useState<Dicts>(EMPTY_DICTS);
  const reloadDicts = useCallback(async () => {
    const d = await api.get<Dicts>('/dicts');
    setCurrencySymbols(d.currency);
    setDicts(d);
  }, []);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [lastRegion, setLR] = useState<Store['lastRegion']>(() => {
    try {
      return JSON.parse(localStorage.getItem(LS_KEY) ?? 'null');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    api.get<Me>('/me').then(setMe).catch((e: Error) => setMeError(e.message));
    reloadDicts().catch(() => {});
    api.get<Load[]>('/saved').then((l) => setSavedIds(new Set(l.map((x) => x.id)))).catch(() => {});
  }, [reloadDicts]);

  const toggleSave = useCallback(
    async (id: number) => {
      const has = savedIds.has(id);
      haptic.tap();
      setSavedIds((s) => {
        const n = new Set(s);
        if (has) n.delete(id);
        else n.add(id);
        return n;
      });
      try {
        if (has) await api.del(`/saved/${id}`);
        else await api.post(`/saved/${id}`);
      } catch {
        // xato bo'lsa holatni qaytaramiz
        setSavedIds((s) => {
          const n = new Set(s);
          if (has) n.add(id);
          else n.delete(id);
          return n;
        });
      }
    },
    [savedIds],
  );

  const setLastRegion = (r: { id: number; name: string; country: string }) => {
    setLR(r);
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(r));
    } catch {
      /* storage yo'q */
    }
  };

  return <Ctx.Provider value={{ me, meError, dicts, reloadDicts, savedIds, toggleSave, lastRegion, setLastRegion }}>{children}</Ctx.Provider>;
}
