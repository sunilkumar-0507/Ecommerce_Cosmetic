import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { cartApi } from '../api/store';
import type { CartView } from '../api/types';
import { useToast } from './ToastContext';
import { AUTH_CHANGED } from './AuthContext';

interface CartCtx {
  cart: CartView;
  loading: boolean;
  open: boolean;
  setOpen: (v: boolean) => void;
  add: (productId: number, qty?: number, variantId?: number | null, opts?: { silent?: boolean; openDrawer?: boolean }) => Promise<boolean>;
  addMany: (items: { product_id: number; variant_id?: number | null; quantity: number }[]) => Promise<{ added: number; failed: { product_id: number; error?: string }[] }>;
  update: (itemId: number, qty: number) => Promise<void>;
  remove: (itemId: number) => Promise<void>;
  refresh: () => Promise<void>;
  setCart: (c: CartView) => void;
}

const EMPTY: CartView = { id: null, items: [], subtotal: 0, item_count: 0, has_issues: false };
const Ctx = createContext<CartCtx>(null as unknown as CartCtx);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartView>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const toast = useToast();

  const refresh = useCallback(async () => {
    try { setCart(await cartApi.get()); } catch { /* keep current */ } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    refresh();
    const onAuth = () => refresh();
    window.addEventListener(AUTH_CHANGED, onAuth);
    return () => window.removeEventListener(AUTH_CHANGED, onAuth);
  }, [refresh]);

  const add: CartCtx['add'] = useCallback(async (productId, qty = 1, variantId = null, opts = {}) => {
    try {
      setCart(await cartApi.add(productId, qty, variantId));
      if (opts.openDrawer !== false) setOpen(true);
      if (!opts.silent) toast('Added to your bag');
      return true;
    } catch (e) {
      toast((e as Error).message, 'error');
      return false;
    }
  }, [toast]);

  const addMany: CartCtx['addMany'] = useCallback(async (items) => {
    const r = await cartApi.addMany(items);
    setCart(r.cart);
    const failed = r.results.filter((x) => !x.ok);
    return { added: r.results.length - failed.length, failed };
  }, []);

  const update = useCallback(async (itemId: number, qty: number) => {
    try { setCart(await cartApi.update(itemId, qty)); } catch (e) { toast((e as Error).message, 'error'); refresh(); }
  }, [toast, refresh]);

  const remove = useCallback(async (itemId: number) => {
    try { setCart(await cartApi.remove(itemId)); } catch (e) { toast((e as Error).message, 'error'); }
  }, [toast]);

  return <Ctx.Provider value={{ cart, loading, open, setOpen, add, addMany, update, remove, refresh, setCart }}>{children}</Ctx.Provider>;
}

export const useCart = () => useContext(Ctx);
