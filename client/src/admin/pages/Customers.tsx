import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { adminApi } from '../api';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, ConfirmDialog, ErrorState, Pagination, Skeleton } from '../../components/ui';
import { Card, FilterSelect, PageHeader, SearchInput, StatCard, Table, Td, Th } from '../components/kit';
import { StatusBadge } from '../../pages/account/OrderParts';
import { date, dateTime, money } from '../../lib/format';

export function Customers() {
  const [sp, setSp] = useSearchParams();
  const q = { q: sp.get('q') || undefined, status: sp.get('status') || undefined, page: Number(sp.get('page') || 1) };
  const { data, loading, error, reload } = useAsync(() => adminApi.customers(q), [sp.toString()]);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };
  return (
    <div>
      <PageHeader title="Customers" crumbs={[{ label: 'Customers' }]} subtitle="Customer accounts only. Passwords and payment details are never exposed." />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchInput value={q.q || ''} onChange={(v) => set('q', v)} placeholder="Name, email or phone" />
        <FilterSelect label="Account status" value={q.status || ''} onChange={(v) => set('status', v)} options={[{ value: '', label: 'All accounts' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Deactivated' }]} />
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={6} loading={loading} empty={!loading && !data?.items.length ? 'No customers yet.' : null} head={<tr><Th>Customer</Th><Th>Phone</Th><Th>Registered</Th><Th>Orders</Th><Th>Paid total</Th><Th>Status</Th></tr>}>
          {data?.items.map((c) => (
            <tr key={c.id} className="hover:bg-ivory/50">
              <Td><Link to={`/admin/customers/${c.id}`} className="font-semibold text-forest hover:underline">{c.first_name} {c.last_name}</Link><span className="block text-xs text-mist">{c.email}</span></Td>
              <Td className="text-mist">{c.phone || '—'}</Td><Td className="text-mist">{date(c.created_at)}</Td><Td>{c.order_count}</Td><Td>{money(c.paid_total)}</Td>
              <Td>{c.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Deactivated</Badge>}</Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <div className="mt-6"><Pagination page={data.page} pages={data.pages} onPage={(n) => set('page', String(n))} /></div>}
    </div>
  );
}

export function CustomerDetail() {
  const { id } = useParams();
  const cid = Number(id);
  const { can } = useAuth();
  const toast = useToast();
  const { data: c, loading, error, reload } = useAsync(() => adminApi.customer(cid), [cid]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (loading) return <Skeleton className="h-96 rounded-2xl" />;
  if (error || !c) return <ErrorState error={error} onRetry={reload} />;
  const paid = c.orders.filter((o) => o.payment_status === 'paid').reduce((s, o) => s + o.total_paise, 0);

  return (
    <div>
      <PageHeader title={`${c.first_name} ${c.last_name}`} crumbs={[{ label: 'Customers', to: '/admin/customers' }, { label: c.email }]} subtitle={`${c.email}${c.phone ? ` · ${c.phone}` : ''} · registered ${date(c.created_at)}`}
        actions={can('customers.write') && <Button size="sm" variant={c.is_active ? 'ghost' : 'secondary'} className={c.is_active ? 'text-[#9B2C2C]' : ''} onClick={() => setConfirm(true)}>{c.is_active ? 'Deactivate account' : 'Reactivate account'}</Button>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Status" value={c.is_active ? 'Active' : 'Deactivated'} tone={c.is_active ? 'good' : 'danger'} hint={c.last_login_at ? `Last sign-in ${dateTime(c.last_login_at)}` : 'Never signed in'} />
        <StatCard label="Orders" value={c.orders.length} />
        <StatCard label="Paid total" value={money(paid)} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <Card title="Order history">
          <Table colSpan={4} empty={c.orders.length ? null : 'No orders yet.'} head={<tr><Th>Order</Th><Th>Date</Th><Th>Total</Th><Th>Status</Th></tr>}>
            {c.orders.map((o) => <tr key={o.id}><Td>{can('orders.read') ? <Link to={`/admin/orders/${o.id}`} className="font-semibold text-forest hover:underline">{o.order_number}</Link> : o.order_number}</Td><Td className="text-mist">{date(o.placed_at)}</Td><Td>{money(o.total_paise)}</Td><Td><div className="flex gap-1"><StatusBadge status={o.fulfillment_status} /><StatusBadge status={o.payment_status} /></div></Td></tr>)}
          </Table>
        </Card>
        <div className="space-y-6">
          <Card title="Saved addresses">{c.addresses.length ? <ul className="space-y-2 text-sm">{c.addresses.map((a, i) => <li key={i}><strong className="text-forest">{a.label}</strong>{a.is_default ? ' · default' : ''}<span className="block text-mist">{a.full_name}, {a.city}, {a.state} {a.postal_code}</span></li>)}</ul> : <p className="text-sm text-mist">None saved.</p>}</Card>
          <Card title="Reviews">{c.reviews.length ? <ul className="space-y-2 text-sm">{c.reviews.map((r) => <li key={r.id} className="flex justify-between gap-2"><span>{r.product_name} · {r.rating}★</span><StatusBadge status={r.status} /></li>)}</ul> : <p className="text-sm text-mist">No reviews.</p>}</Card>
        </div>
      </div>
      <ConfirmDialog open={confirm} title={c.is_active ? 'Deactivate this account?' : 'Reactivate this account?'} tone={c.is_active ? 'danger' : 'primary'} loading={busy}
        body={c.is_active ? 'The customer will be signed out everywhere and won’t be able to sign in. Their orders are kept.' : 'The customer will be able to sign in again.'}
        onClose={() => setConfirm(false)}
        onConfirm={async () => { setBusy(true); try { await adminApi.setCustomerActive(cid, !c.is_active); toast('Account updated'); reload(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); setConfirm(false); } }} />
    </div>
  );
}
