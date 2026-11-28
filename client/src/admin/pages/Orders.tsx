import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { adminApi } from '../api';
import type { Fulfillment } from '../../api/types';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, ConfirmDialog, ErrorState, Input, Pagination, Skeleton, Textarea } from '../../components/ui';
import { Card, FilterSelect, PageHeader, SearchInput, Table, Td, Th } from '../components/kit';
import { StatusBadge } from '../../pages/account/OrderParts';
import { dateTime, money, statusLabel } from '../../lib/format';

const F_OPTS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const P_OPTS = ['pending', 'paid', 'void', 'refund_pending', 'refunded', 'failed'];

export function Orders() {
  const [sp, setSp] = useSearchParams();
  const q = { q: sp.get('q') || undefined, status: sp.get('status') || undefined, payment_status: sp.get('payment_status') || undefined, from: sp.get('from') || undefined, to: sp.get('to') || undefined, page: Number(sp.get('page') || 1) };
  const { data, loading, error, reload } = useAsync(() => adminApi.orders(q), [sp.toString()]);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };

  return (
    <div>
      <PageHeader title="Orders" crumbs={[{ label: 'Orders' }]} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={q.q || ''} onChange={(v) => set('q', v)} placeholder="Order no., name, email, phone" />
        <FilterSelect label="Fulfillment" value={q.status || ''} onChange={(v) => set('status', v)} options={[{ value: '', label: 'All fulfillment' }, ...F_OPTS.map((s) => ({ value: s, label: statusLabel(s) }))]} />
        <FilterSelect label="Payment" value={q.payment_status || ''} onChange={(v) => set('payment_status', v)} options={[{ value: '', label: 'All payments' }, ...P_OPTS.map((s) => ({ value: s, label: statusLabel(s) }))]} />
        <label className="flex items-center gap-2 text-sm text-mist">From <input type="date" value={q.from || ''} onChange={(e) => set('from', e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm" /></label>
        <label className="flex items-center gap-2 text-sm text-mist">To <input type="date" value={q.to || ''} onChange={(e) => set('to', e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm" /></label>
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={7} loading={loading} empty={!loading && !data?.items.length ? 'No orders match.' : null} head={<tr><Th>Order</Th><Th>Customer</Th><Th>Date</Th><Th>Items</Th><Th>Total</Th><Th>Payment</Th><Th>Fulfillment</Th></tr>}>
          {data?.items.map((o) => (
            <tr key={o.id} className="hover:bg-ivory/50">
              <Td><Link to={`/admin/orders/${o.id}`} className="font-semibold text-forest hover:underline">{o.order_number}</Link></Td>
              <Td><span className="block text-forest">{o.customer_name}</span><span className="text-xs text-mist">{o.email}{!o.user_id && ' · guest'}</span></Td>
              <Td className="whitespace-nowrap text-mist">{dateTime(o.placed_at)}</Td>
              <Td>{o.item_count}</Td>
              <Td className="font-semibold">{money(o.total_paise)}</Td>
              <Td><span className="block text-xs text-mist">{o.payment_method === 'cod' ? 'COD' : 'Test payment'}</span><StatusBadge status={o.payment_status} /></Td>
              <Td><StatusBadge status={o.fulfillment_status} /></Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <div className="mt-6 flex items-center justify-between"><p className="text-sm text-mist">{data.total} orders</p><Pagination page={data.page} pages={data.pages} onPage={(n) => set('page', String(n))} /></div>}
    </div>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const oid = Number(id);
  const { can } = useAuth();
  const toast = useToast();
  const { data: o, loading, error, reload } = useAsync(() => adminApi.order(oid), [oid]);
  const [next, setNext] = useState<Fulfillment | null>(null);
  const [note, setNote] = useState('');
  const [tracking, setTracking] = useState<{ carrier: string; tracking_number: string } | null>(null);
  const [refund, setRefund] = useState<{ reference: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const writable = can('orders.write');

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try { await fn(); toast(msg); reload(); return true; } catch (e) { toast((e as Error).message, 'error'); return false; } finally { setBusy(false); }
  };

  if (loading) return <Skeleton className="h-96 rounded-2xl" />;
  if (error || !o) return <ErrorState error={error} onRetry={reload} />;
  const tr = tracking ?? { carrier: o.carrier || '', tracking_number: o.tracking_number || '' };

  return (
    <div>
      <PageHeader title={`Order ${o.order_number}`} crumbs={[{ label: 'Orders', to: '/admin/orders' }, { label: o.order_number }]} subtitle={`Placed ${dateTime(o.placed_at)}`}
        actions={<div className="flex gap-2"><StatusBadge status={o.fulfillment_status} /><StatusBadge status={o.payment_status} /></div>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title="Items">
            <ul className="divide-y divide-line">
              {o.items.map((it) => (
                <li key={it.id} className="flex items-center gap-4 py-3">
                  <img src={it.image_url || ''} alt="" className="h-14 w-12 rounded-md bg-ivory-deep object-cover" />
                  <div className="min-w-0 flex-1 text-sm">{it.product_id ? <Link to={`/admin/products/${it.product_id}`} className="font-semibold text-forest hover:underline">{it.product_name}</Link> : <span className="font-semibold">{it.product_name}</span>}<span className="block text-xs text-mist">{it.variant_name ? `${it.variant_name} · ` : ''}{it.sku}</span></div>
                  <span className="text-sm text-mist">{it.quantity} × {money(it.unit_price_paise)}</span>
                  <span className="w-24 text-right text-sm font-semibold">{money(it.line_total_paise)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between"><dt className="text-mist">Subtotal</dt><dd>{money(o.subtotal_paise)}</dd></div>
              {o.discount_paise > 0 && <div className="flex justify-between"><dt className="text-mist">Discount ({o.coupon_code})</dt><dd>−{money(o.discount_paise)}</dd></div>}
              <div className="flex justify-between"><dt className="text-mist">Shipping ({o.shipping_method})</dt><dd>{money(o.shipping_paise)}</dd></div>
              {o.tax_paise > 0 && <div className="flex justify-between"><dt className="text-mist">Tax (included)</dt><dd>{money(o.tax_paise)}</dd></div>}
              <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>Total</dt><dd>{money(o.total_paise)}</dd></div>
            </dl>
          </Card>

          <Card title="Status history">
            <ol className="space-y-3">
              {o.history.map((h, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${h.kind === 'payment' ? 'bg-clay' : 'bg-moss'}`} />
                  <div><p className="text-forest"><span className="text-xs uppercase tracking-wide text-mist">{h.kind}</span> {h.from_status ? `${statusLabel(h.from_status)} → ` : ''}<strong>{statusLabel(h.to_status)}</strong></p>
                    <p className="text-xs text-mist">{dateTime(h.created_at)}{h.changed_by_name ? ` · ${h.changed_by_name}` : ''}{h.note ? ` · ${h.note}` : ''}</p></div>
                </li>
              ))}
            </ol>
          </Card>

          {o.payments && o.payments.length > 0 && (
            <Card title="Payment records">
              <Table colSpan={5} head={<tr><Th>Type</Th><Th>Provider</Th><Th>Amount</Th><Th>Status</Th><Th>Reference</Th></tr>}>
                {o.payments.map((p) => <tr key={p.id}><Td className="capitalize">{p.type}</Td><Td>{p.provider === 'dev_simulated' ? 'Simulated (dev)' : p.provider.toUpperCase()}</Td><Td>{money(p.amount_paise)}</Td><Td className="capitalize">{p.status}</Td><Td className="text-xs text-mist">{p.provider_reference || '—'}{p.note && <span className="block">{p.note}</span>}</Td></tr>)}
              </Table>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {writable && (
            <Card title="Update fulfillment">
              {o.allowed_transitions && o.allowed_transitions.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">{o.allowed_transitions.map((s) => <Button key={s} size="sm" variant={s === 'cancelled' ? 'ghost' : 'secondary'} className={s === 'cancelled' ? 'text-[#9B2C2C]' : ''} onClick={() => { setNote(''); setNext(s); }}>Mark {statusLabel(s).toLowerCase()}</Button>)}</div>
                  <p className="text-xs text-mist">Only valid next steps are offered. Cancelling restores stock and releases any coupon use.</p>
                </div>
              ) : <p className="text-sm text-mist">This order is {statusLabel(o.fulfillment_status).toLowerCase()} — no further fulfillment changes.</p>}
            </Card>
          )}
          <Card title="Shipping & tracking">
            <address className="mb-4 text-sm not-italic text-mist">{o.customer_name}<br />{o.ship_line1}{o.ship_line2 && <>, {o.ship_line2}</>}<br />{o.ship_city}, {o.ship_state} {o.ship_postal_code}<br />{o.phone} · {o.email}</address>
            {o.customer_note && <p className="mb-4 rounded-lg bg-ivory px-3 py-2 text-sm"><strong>Customer note:</strong> {o.customer_note}</p>}
            {writable ? (
              <div className="space-y-3">
                <Input label="Carrier" value={tr.carrier} onChange={(e) => setTracking({ ...tr, carrier: e.target.value })} />
                <Input label="Tracking number" value={tr.tracking_number} onChange={(e) => setTracking({ ...tr, tracking_number: e.target.value })} hint="Required before marking as shipped." />
                <Button size="sm" variant="secondary" loading={busy} disabled={!tracking} onClick={() => run(() => adminApi.setTracking(oid, tr), 'Tracking saved').then(() => setTracking(null))}>Save tracking</Button>
              </div>
            ) : <p className="text-sm">{o.tracking_number ? `${o.carrier || ''} ${o.tracking_number}` : 'No tracking yet.'}</p>}
          </Card>
          <Card title="Payment">
            <p className="text-sm text-mist">{o.payment_method === 'cod' ? 'Cash on delivery' : 'Development test payment (simulated — no money moved)'}</p>
            <div className="mt-2"><StatusBadge status={o.payment_status} /></div>
            {writable && o.payment_status === 'refund_pending' && (
              <div className="mt-4 rounded-xl bg-[#FBEFD5] p-3 text-[13px] text-[#7A5410]">
                <p>Refund required. Issue it with your payment provider, then record the confirmed refund reference here.</p>
                <Button size="sm" className="mt-3" onClick={() => setRefund({ reference: '', note: '' })}>Record confirmed refund</Button>
              </div>
            )}
            {writable && o.payment_method === 'cod' && o.payment_status === 'pending' && o.fulfillment_status === 'delivered' && (
              <Button size="sm" variant="secondary" className="mt-4" loading={busy} onClick={() => run(() => adminApi.codCollected(oid), 'Cash collection recorded')}>Record cash collected</Button>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog open={!!next} title={`Mark order as ${next ? statusLabel(next).toLowerCase() : ''}?`} tone={next === 'cancelled' ? 'danger' : 'primary'} confirmLabel="Confirm" loading={busy}
        body={next === 'cancelled' ? `Stock will be restored. ${o.payment_status === 'paid' ? 'Payment will move to “Refund pending” until you record a confirmed refund.' : 'The unpaid payment will be voided.'}` : next === 'shipped' && !o.tracking_number && !tracking?.tracking_number ? 'Add a tracking number first — the server will reject shipping without one.' : undefined}
        onClose={() => setNext(null)}
        onConfirm={() => next && run(() => adminApi.setOrderStatus(oid, { status: next, note: note || undefined, ...(tracking ? tracking : {}) }), `Order marked ${statusLabel(next).toLowerCase()}`).then((ok) => ok && setNext(null))}>
        <Textarea className="mt-4" label="Internal note" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </ConfirmDialog>
      <ConfirmDialog open={!!refund} title="Record confirmed refund" confirmLabel="Mark refunded" loading={busy} onClose={() => setRefund(null)}
        body="Only record a refund after the payment provider has confirmed it."
        onConfirm={() => refund && run(() => adminApi.recordRefund(oid, { reference: refund.reference, note: refund.note || undefined }), 'Refund recorded').then((ok) => ok && setRefund(null))}>
        {refund && <div className="mt-4 space-y-3"><Input label="Provider refund reference" value={refund.reference} onChange={(e) => setRefund({ ...refund, reference: e.target.value })} /><Input label="Note" optional value={refund.note} onChange={(e) => setRefund({ ...refund, note: e.target.value })} /></div>}
      </ConfirmDialog>
    </div>
  );
}
