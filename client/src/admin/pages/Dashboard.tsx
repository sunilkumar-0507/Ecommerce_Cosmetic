import { Link } from 'react-router-dom';
import { adminApi } from '../api';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { ErrorState, Skeleton } from '../../components/ui';
import { Card, PageHeader, StatCard, Table, Td, Th } from '../components/kit';
import { StatusBadge } from '../../pages/account/OrderParts';
import { date, dateTime, money, titleCase } from '../../lib/format';

function DailyChart({ data }: { data: { day: string; orders: number; revenue: number }[] }) {
  // Fill the last 14 days so empty days show as gaps rather than disappearing.
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - (13 - i)); return d.toISOString().slice(0, 10); });
  const map = new Map(data.map((d) => [String(d.day).slice(0, 10), d]));
  const rows = days.map((d) => ({ day: d, orders: map.get(d)?.orders || 0, revenue: map.get(d)?.revenue || 0 }));
  const max = Math.max(1, ...rows.map((r) => r.revenue));
  return (
    <div>
      <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Paid revenue per day over the last 14 days">
        {rows.map((r) => (
          <div key={r.day} className="group relative flex h-full flex-1 flex-col justify-end">
            <div className="rounded-t-md bg-moss/80 transition group-hover:bg-forest" style={{ height: `${Math.max(r.revenue ? 4 : 1, (r.revenue / max) * 100)}%`, opacity: r.revenue ? 1 : 0.25 }} />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-forest px-2 py-1 text-[11px] text-ivory group-hover:block">{date(r.day, { day: 'numeric', month: 'short' })}: {money(r.revenue)} · {r.orders} order{r.orders === 1 ? '' : 's'}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-mist"><span>{date(rows[0].day, { day: 'numeric', month: 'short' })}</span><span>Today</span></div>
    </div>
  );
}

export default function Dashboard() {
  const { can } = useAuth();
  const { data, loading, error, reload } = useAsync(() => adminApi.dashboard(), []);
  if (loading) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const m = data.metrics;
  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Live figures from the store database." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue (paid orders)" value={money(m.revenue_paid_paise)} hint={`${m.paid_orders} paid · ${money(m.revenue_30d_paise)} in the last 30 days`} icon="percent" />
        <StatCard label="Total orders" value={m.total_orders} hint="All orders, every status" icon="box" to={can('orders.read') ? '/admin/orders' : undefined} />
        <StatCard label="Awaiting processing" value={m.awaiting_processing} tone={m.awaiting_processing ? 'warn' : 'neutral'} hint="Pending, confirmed or processing" icon="refresh" to={can('orders.read') ? '/admin/orders?status=pending' : undefined} />
        <StatCard label="Registered customers" value={m.customers} hint={`${m.new_customers_30d} new in 30 days`} icon="users" to={can('customers.read') ? '/admin/customers' : undefined} />
        <StatCard label="Published products" value={m.published_products} hint={`${m.draft_products} draft`} icon="tag" to="/admin/products?status=published" />
        <StatCard label="Low stock" value={m.low_stock} tone={m.low_stock ? 'warn' : 'neutral'} hint={`Published, at or below threshold (default ${m.low_stock_default})`} icon="inventory" to="/admin/inventory?stock=low" />
        <StatCard label="Out of stock" value={m.out_of_stock} tone={m.out_of_stock ? 'danger' : 'neutral'} hint="Published products with no stock" icon="alert" to="/admin/inventory?stock=out" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Paid revenue · last 14 days"><DailyChart data={data.daily} /></Card>
        <Card title="Bestselling products" actions={<span className="text-xs text-mist">Units in non-cancelled orders</span>}>
          {data.bestsellers.length === 0 ? <p className="py-6 text-center text-sm text-mist">Not enough order data yet.</p> : (
            <ol className="space-y-3">
              {data.bestsellers.map((b, i) => (
                <li key={`${b.product_id}-${i}`} className="flex items-center gap-3 text-sm">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-sage-wash text-xs font-bold text-forest">{i + 1}</span>
                  <span className="flex-1 truncate text-forest">{b.product_name}</span>
                  <span className="tabular-nums text-mist">{b.units} sold</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {can('orders.read') && (
          <div>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-[15px] font-semibold text-forest">Recent orders</h2><Link to="/admin/orders" className="text-sm font-semibold text-forest underline">All orders</Link></div>
            <Table colSpan={5} empty={data.recent_orders.length ? null : 'No orders yet.'} head={<tr><Th>Order</Th><Th>Customer</Th><Th>Date</Th><Th>Total</Th><Th>Status</Th></tr>}>
              {data.recent_orders.map((o) => (
                <tr key={o.id} className="hover:bg-ivory/50">
                  <Td><Link to={`/admin/orders/${o.id}`} className="font-semibold text-forest hover:underline">{o.order_number}</Link></Td>
                  <Td>{o.customer_name}</Td><Td className="text-mist">{dateTime(o.placed_at)}</Td><Td>{money(o.total_paise)}</Td>
                  <Td><div className="flex gap-1"><StatusBadge status={o.fulfillment_status} /><StatusBadge status={o.payment_status} /></div></Td>
                </tr>
              ))}
            </Table>
          </div>
        )}
        {can('audit.read') && (
          <Card title="Recent admin activity" actions={<Link to="/admin/audit" className="text-sm font-semibold text-forest underline">Audit log</Link>}>
            {data.activity.length === 0 ? <p className="text-sm text-mist">No activity yet.</p> : (
              <ul className="space-y-3 text-sm">
                {data.activity.map((a) => <li key={a.id}><p className="text-forest"><strong>{a.user_name || 'System'}</strong> · {titleCase(a.action.replace('.', ' '))}{a.entity_id ? ` #${a.entity_id}` : ''}</p><p className="text-xs text-mist">{dateTime(a.created_at)}</p></li>)}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
