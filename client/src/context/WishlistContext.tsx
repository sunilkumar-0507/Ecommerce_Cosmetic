import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useToast } from './ToastContext';

/** Wishlist kept in the browser (works for guests too). Stores product ids only. */
interface WishlistCtx { ids: number[]; has: (id: number) => boolean; toggle: (id: number, name?: string) => void; clear: () => void }
const KEY = 'qv-wishlist';
const MAX = 24;
const Ctx = createContext<WishlistCtx>({ ids: [], has: () => false, toggle: () => {}, clear: () => {} });

function load(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => Number.isInteger(x)).slice(0, MAX) : [];
  } catch { return []; }
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<number[]>(load);
  const toast = useToast();
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* storage unavailable */ } }, [ids]);

  const toggle = useCallback((id: number, name?: string) => {
    setIds((cur) => {
      if (cur.includes(id)) { toast(name ? `${name} removed from wishlist` : 'Removed from wishlist'); return cur.filter((x) => x !== id); }
      toast(name ? `${name} added to wishlist` : 'Added to wishlist');
      return [id, ...cur].slice(0, MAX);
    });
  }, [toast]);

  return <Ctx.Provider value={{ ids, has: (id) => ids.includes(id), toggle, clear: () => setIds([]) }}>{children}</Ctx.Provider>;
}

export const useWishlist = () => useContext(Ctx);
