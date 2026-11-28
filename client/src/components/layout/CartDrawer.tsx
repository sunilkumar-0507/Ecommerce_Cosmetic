import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';
import { Button, Drawer, EmptyState, QuantityStepper } from '../ui';
import { Icon } from '../ui/Icon';
import { money } from '../../lib/format';

export function FreeShippingMeter({ subtotal }: { subtotal: number }) {
  const { store } = useStore();
  const threshold = store?.settings.shipping.methods.find((m) => m.code === 'standard')?.free_over_paise;
  if (!threshold || subtotal === 0) return null;
  const remaining = threshold - subtotal;
  const pct = Math.min(100, Math.round((subtotal / threshold) * 100));
  return (
    <div className="rounded-xl bg-sage-wash px-4 py-3">
      <p className="text-[13px] text-forest">{remaining > 0 ? <>You’re <strong>{money(remaining)}</strong> away from free standard delivery.</> : <>You’ve unlocked <strong>free standard delivery</strong>.</>}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to free delivery">
        <div className="h-full rounded-full bg-moss transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function CartDrawer() {
  const { cart, open, setOpen, update, remove } = useCart();
  const nav = useNavigate();
  const go = (to: string) => { setOpen(false); nav(to); };

  return (
    <Drawer open={open} onClose={() => setOpen(false)} title={`Your bag${cart.item_count ? ` (${cart.item_count})` : ''}`}
      footer={cart.items.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between"><span className="text-sm text-mist">Subtotal</span><span className="text-lg font-semibold text-forest">{money(cart.subtotal)}</span></div>
          <p className="text-xs text-mist">Shipping and discounts are calculated at checkout.</p>
          <Button block size="lg" onClick={() => go('/checkout')} disabled={cart.item_count === 0}>Checkout</Button>
          <Button block variant="secondary" onClick={() => go('/cart')}>View bag</Button>
        </div>
      )}>
      {cart.items.length === 0 ? (
        <div className="p-5"><EmptyState icon="bag" title="Your bag is empty" body="Explore our bestsellers or build a routine matched to you." action={<Button onClick={() => go('/shop')}>Start shopping</Button>} /></div>
      ) : (
        <div className="space-y-4 p-5">
          <FreeShippingMeter subtotal={cart.subtotal} />
          <ul className="divide-y divide-line">
            {cart.items.map((it) => (
              <li key={it.id} className="flex gap-4 py-4">
                <Link to={`/products/${it.slug}`} onClick={() => setOpen(false)} className="shrink-0"><img src={it.image_url || ''} alt="" className="h-24 w-20 rounded-lg bg-ivory-deep object-cover" /></Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/products/${it.slug}`} onClick={() => setOpen(false)} className="line-clamp-2 text-sm font-semibold text-forest hover:underline">{it.name}</Link>
                  {it.variant_name && <p className="text-xs text-mist">{it.variant_name}</p>}
                  {it.issue && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-clay-dark"><Icon name="alert" className="h-3.5 w-3.5" />{it.issue}</p>}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <QuantityStepper size="sm" value={it.quantity} max={Math.max(it.available_qty, 1)} onChange={(q) => update(it.id, q)} />
                    <span className="text-sm font-semibold text-forest">{money(it.line_total)}</span>
                  </div>
                  <button onClick={() => remove(it.id)} className="mt-2 text-xs text-mist underline underline-offset-2 hover:text-clay-dark">Remove</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Drawer>
  );
}
