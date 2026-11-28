import { Link } from 'react-router-dom';
import type { Order } from '../../api/types';
import { Badge, type BadgeTone } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { cx, dateTime, money, statusLabel } from '../../lib/format';

const TONE: Record<string, BadgeTone> = {
  pending: 'warn', confirmed: 'info', processing: 'info', shipped: 'sage', delivered: 'success', cancelled: 'danger',
  paid: 'success', failed: 'danger', void: 'neutral', refund_pending: 'warn', refunded: 'neutral',
  draft: 'neutral', published: 'success', archived: 'neutral', approved: 'success', rejected: 'danger',
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={TONE[status] || 'neutral'}>{statusLabel(status)}</Badge>;

const STEPS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'] as const;

export function OrderTimeline({ order }: { order: Order }) {
  if (order.fulfillment_status === 'cancelled') {
    return <div className="rounded-2xl bg-[#F6DEDE] px-5 py-4 text-sm text-[#8A2626]"><p className="font-semibold">This order was cancelled.</p>{order.payment_status === 'refund_pending' && <p className="mt-1">A refund is being processed to your original payment method.</p>}{order.payment_status === 'refunded' && <p className="mt-1">Your refund has been completed.</p>}</div>;
  }
  const idx = STEPS.indexOf(order.fulfillment_status as (typeof STEPS)[number]);
  const when = (s: string) => order.history.find((h) => h.kind === 'fulfillment' && h.to_status === s)?.created_at;
  return (
    <div className="rounded-3xl bg-ivory-card p-6 ring-1 ring-line">
      <ol className="grid grid-cols-5 gap-2" aria-label="Order progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-col items-center text-center" aria-current={i === idx ? 'step' : undefined}>
            <span className={cx('grid h-8 w-8 place-items-center rounded-full text-xs font-bold', i <= idx ? 'bg-forest text-ivory' : 'bg-ivory-deep text-mist')}>{i < idx ? <Icon name="check" className="h-4 w-4" /> : i + 1}</span>
            <span className={cx('mt-2 text-[11px] font-semibold sm:text-xs', i <= idx ? 'text-forest' : 'text-mist')}>{statusLabel(s)}</span>
            {when(s) && <span className="hidden text-[11px] text-mist sm:block">{dateTime(when(s)!)}</span>}
          </li>
        ))}
      </ol>
      {order.tracking_number && <p className="mt-5 border-t border-line pt-4 text-sm text-forest"><Icon name="truck" className="mr-2 inline h-4 w-4 text-moss" />{order.carrier ? `${order.carrier} · ` : ''}Tracking number <strong>{order.tracking_number}</strong></p>}
    </div>
  );
}

export function OrderSummary({ order: o, reviewLinks }: { order: Order; reviewLinks?: boolean }) {
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_280px]">
      <div className="rounded-3xl bg-ivory-card p-6 ring-1 ring-line">
        <h2 className="mb-4 font-serif text-xl text-forest">Items</h2>
        <ul className="divide-y divide-line">
          {o.items.map((it) => (
            <li key={it.id} className="flex gap-4 py-4 first:pt-0">
              <img src={it.image_url || ''} alt="" className="h-20 w-16 rounded-lg bg-ivory-deep object-cover" />
              <div className="min-w-0 flex-1 text-sm">
                {it.product_id ? <Link to={`/products/${it.product_slug}`} className="font-semibold text-forest hover:underline">{it.product_name}</Link> : <p className="font-semibold text-forest">{it.product_name}</p>}
                {it.variant_name && <p className="text-mist">{it.variant_name}</p>}
                <p className="text-mist">{it.quantity} × {money(it.unit_price_paise)}</p>
                {reviewLinks && o.fulfillment_status === 'delivered' && it.product_id && (
                  o.reviews?.[it.product_id] ? <p className="mt-1 text-xs text-moss">Review {statusLabel(o.reviews[it.product_id]).toLowerCase()}</p>
                    : <Link to={`/account/reviews?product=${it.product_id}`} className="mt-1 inline-block text-xs font-semibold text-forest underline">Write a review</Link>
                )}
              </div>
              <p className="text-sm font-semibold text-forest">{money(it.line_total_paise)}</p>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
          <div className="flex justify-between"><dt className="text-mist">Subtotal</dt><dd>{money(o.subtotal_paise)}</dd></div>
          {o.discount_paise > 0 && <div className="flex justify-between"><dt className="text-mist">Discount{o.coupon_code ? ` (${o.coupon_code})` : ''}</dt><dd className="text-moss">−{money(o.discount_paise)}</dd></div>}
          <div className="flex justify-between"><dt className="text-mist">Shipping</dt><dd>{o.shipping_paise ? money(o.shipping_paise) : 'Free'}</dd></div>
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold text-forest"><dt>Total</dt><dd>{money(o.total_paise)}</dd></div>
          {o.tax_paise > 0 && <p className="text-xs text-mist">Includes {money(o.tax_paise)} tax</p>}
        </dl>
      </div>
      <div className="space-y-4 text-sm">
        <div className="rounded-3xl bg-ivory-card p-6 ring-1 ring-line">
          <h3 className="mb-2 font-semibold text-forest">Delivery</h3>
          <address className="not-italic text-mist">{o.customer_name}<br />{o.ship_line1}{o.ship_line2 && <><br />{o.ship_line2}</>}<br />{o.ship_city}, {o.ship_state} {o.ship_postal_code}<br />{o.phone}</address>
        </div>
        <div className="rounded-3xl bg-ivory-card p-6 ring-1 ring-line">
          <h3 className="mb-2 font-semibold text-forest">Payment</h3>
          <p className="text-mist">{o.payment_method === 'cod' ? 'Cash on delivery' : 'Test payment (simulated)'}</p>
          <div className="mt-2"><StatusBadge status={o.payment_status} /></div>
        </div>
      </div>
    </div>
  );
}
