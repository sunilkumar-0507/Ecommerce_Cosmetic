import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useSeo } from '../lib/seo';
import { ButtonLink, Container, EmptyState, QuantityStepper, Skeleton } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { FreeShippingMeter } from '../components/layout/CartDrawer';
import { money } from '../lib/format';

export default function Cart() {
  const { cart, loading, update, remove } = useCart();
  useSeo({ title: 'Your bag — Qirevane', noindex: true });

  return (
    <Container className="py-10 sm:py-14">
      <h1 className="font-serif text-4xl font-light text-forest">Your bag</h1>
      {loading ? <Skeleton className="mt-8 h-64" /> : cart.items.length === 0 ? (
        <div className="mt-8"><EmptyState icon="bag" title="Your bag is empty" body="Find something you’ll love — or let us build a routine for you." action={<div className="flex flex-wrap justify-center gap-3"><ButtonLink to="/shop">Shop all</ButtonLink><ButtonLink to="/build-your-routine" variant="secondary">Build a routine</ButtonLink></div>} /></div>
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
          <div>
            {cart.has_issues && <p className="mb-4 flex items-center gap-2 rounded-xl bg-clay-soft px-4 py-3 text-sm text-clay-dark" role="alert"><Icon name="alert" className="h-4 w-4" />Some items need attention before checkout. They are not included in your subtotal.</p>}
            <ul className="divide-y divide-line border-y border-line">
              {cart.items.map((it) => (
                <li key={it.id} className="flex gap-4 py-6 sm:gap-6">
                  <Link to={`/products/${it.slug}`} className="shrink-0"><img src={it.image_url || ''} alt="" className="h-32 w-28 rounded-xl bg-ivory-deep object-cover" /></Link>
                  <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:justify-between sm:gap-6">
                    <div className="min-w-0">
                      <Link to={`/products/${it.slug}`} className="font-serif text-lg text-forest hover:underline">{it.name}</Link>
                      {it.variant_name && <p className="text-sm text-mist">{it.variant_name}</p>}
                      <p className="mt-1 text-sm text-mist">{money(it.unit_price)} each{it.compare_at && <span className="ml-2 line-through">{money(it.compare_at)}</span>}</p>
                      {it.issue && <p className="mt-2 text-sm font-semibold text-clay-dark">{it.issue}</p>}
                      <div className="mt-4 flex items-center gap-4">
                        <QuantityStepper size="sm" value={it.quantity} max={Math.max(it.available_qty, 1)} onChange={(q) => update(it.id, q)} />
                        <button onClick={() => remove(it.id)} className="text-sm text-mist underline underline-offset-2 hover:text-clay-dark">Remove</button>
                      </div>
                    </div>
                    <p className="mt-3 font-semibold text-forest sm:mt-0">{money(it.line_total)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <aside className="h-fit space-y-5 rounded-3xl bg-ivory-card p-6 ring-1 ring-line lg:sticky lg:top-28">
            <h2 className="font-serif text-xl text-forest">Summary</h2>
            <FreeShippingMeter subtotal={cart.subtotal} />
            <div className="flex justify-between text-sm"><span className="text-mist">Subtotal ({cart.item_count} items)</span><span className="font-semibold text-forest">{money(cart.subtotal)}</span></div>
            <p className="text-xs text-mist">Coupons, shipping and taxes are calculated securely at checkout.</p>
            <ButtonLink to="/checkout" size="lg" className="w-full">Checkout</ButtonLink>
            <Link to="/shop" className="block text-center text-sm font-semibold text-forest underline underline-offset-4">Continue shopping</Link>
          </aside>
        </div>
      )}
    </Container>
  );
}
