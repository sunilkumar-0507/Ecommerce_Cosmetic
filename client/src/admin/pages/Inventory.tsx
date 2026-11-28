import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminApi, type InventoryRow } from '../api';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, ErrorState, Input, Modal, Pagination, Select } from '../../components/ui';
import { Card, FilterSelect, PageHeader, SearchInput, Table, Td, Th } from '../components/kit';
import { dateTime, titleCase } from '../../lib/format';

export default function Inventory() {
  const [sp, setSp] = useSearchParams();
  const { can } = useAuth();
  const toast = useToast();
  const q = { q: sp.get('q') || undefined, stock: sp.get('stock') || 'all', page: Number(sp.get('page') || 1) };
  const { data, loading, error, reload } = useAsync(() => adminApi.inventory(q), [sp.toString()]);
  const [mPage, setMPage] = useState(1);
  const movements = useAsync(() => adminApi.movements({ page: mPage }), [mPage]);
  const [adj, setAdj] = useState<{ row: InventoryRow; mode: 'change' | 'set'; quantity: string; reason: string; note: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v && v !== 'all') n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };

  const submit = async () => {
    if (!adj) return;
    const qty = Number(adj.quantity);
    if (!Number.isInteger(qty) || (adj.mode === 'set' && qty < 0) || (adj.mode === 'change' && qty === 0)) { toast(adj.mode === 'set' ? 'Enter a whole number, 0 or more' : 'Enter a non-zero whole number (negative to remove)', 'error'); return; }
    setSaving(true);
    try {
      const r = await adminApi.adjust({ product_id: adj.row.product_id, variant_id: adj.row.variant_id, mode: adj.mode, quantity: qty, reason: adj.reason, note: adj.note });
      toast(`Stock updated: ${r.from} → ${r.to}`); setAdj(null); reload(); movements.reload();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setSaving(false); }
  };

  const preview = adj ? (adj.mode === 'set' ? Number(adj.quantity || 0) : adj.row.stock + Number(adj.quantity || 0)) : 0;

  return (
    <div>
      <PageHeader title="Inventory" crumbs={[{ label: 'Inventory' }]} subtitle="Every change is recorded with a reason, timestamp and staff member. Checkout locks stock rows to prevent overselling." />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchInput value={q.q || ''} onChange={(v) => set('q', v)} placeholder="Search product or SKU" />
        <FilterSelect label="Stock filter" value={q.stock} onChange={(v) => set('stock', v)} options={[{ value: 'all', label: 'All items' }, { value: 'low', label: 'Low stock' }, { value: 'out', label: 'Out of stock' }]} />
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={6} loading={loading} empty={!loading && !data?.items.length ? 'Nothing matches.' : null} head={<tr><Th>Item</Th><Th>SKU</Th><Th>Status</Th><Th>In stock</Th><Th>Threshold</Th><Th className="text-right">Adjust</Th></tr>}>
          {data?.items.map((r) => (
            <tr key={`${r.product_id}-${r.variant_id}`} className="hover:bg-ivory/50">
              <Td><Link to={`/admin/products/${r.product_id}`} className="font-semibold text-forest hover:underline">{r.name}</Link>{r.variant_name && <span className="text-mist"> · {r.variant_name}</span>}</Td>
              <Td className="text-mist">{r.sku}</Td>
              <Td><Badge tone={r.status === 'published' ? 'success' : 'neutral'}>{r.status}</Badge></Td>
              <Td>{r.stock <= 0 ? <Badge tone="danger">Out · {r.stock}</Badge> : r.stock <= r.threshold ? <Badge tone="warn">Low · {r.stock}</Badge> : <span className="tabular-nums">{r.stock}</span>}</Td>
              <Td className="text-mist">{r.threshold}</Td>
              <Td className="text-right">{can('inventory.write') && <Button size="sm" variant="secondary" onClick={() => setAdj({ row: r, mode: 'change', quantity: '', reason: 'restock', note: '' })}>Adjust</Button>}</Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <div className="mt-4"><Pagination page={data.page} pages={data.pages} onPage={(n) => set('page', String(n))} /></div>}

      <Card title="Stock movement history" className="mt-8">
        <Table colSpan={6} loading={movements.loading} empty={!movements.loading && !movements.data?.items.length ? 'No movements yet.' : null} head={<tr><Th>When</Th><Th>Item</Th><Th>Change</Th><Th>After</Th><Th>Reason</Th><Th>By</Th></tr>}>
          {movements.data?.items.map((m) => (
            <tr key={m.id}>
              <Td className="whitespace-nowrap text-mist">{dateTime(m.created_at)}</Td>
              <Td>{m.product_name}{m.variant_name && <span className="text-mist"> · {m.variant_name}</span>}</Td>
              <Td className={m.change_qty > 0 ? 'font-semibold text-[#2E6B3A]' : 'font-semibold text-[#9B2C2C]'}>{m.change_qty > 0 ? '+' : ''}{m.change_qty}</Td>
              <Td className="tabular-nums">{m.quantity_after}</Td>
              <Td>{titleCase(m.reason)}{m.order_number && <span className="text-mist"> · {m.order_number}</span>}{m.note && <span className="block text-xs text-mist">{m.note}</span>}</Td>
              <Td className="text-mist">{m.user_name || (m.reason === 'order' ? 'Checkout' : '—')}</Td>
            </tr>
          ))}
        </Table>
        {movements.data && <div className="mt-4"><Pagination page={movements.data.page} pages={movements.data.pages} onPage={setMPage} /></div>}
      </Card>

      <Modal open={!!adj} onClose={() => setAdj(null)} title="Adjust stock" footer={<><Button variant="ghost" onClick={() => setAdj(null)}>Cancel</Button><Button loading={saving} onClick={submit}>Record adjustment</Button></>}>
        {adj && (
          <div className="space-y-4">
            <p className="text-sm"><strong className="text-forest">{adj.row.name}{adj.row.variant_name ? ` · ${adj.row.variant_name}` : ''}</strong><span className="block text-mist">Currently {adj.row.stock} in stock</span></p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Type" value={adj.mode} onChange={(e) => setAdj({ ...adj, mode: e.target.value as 'change' | 'set' })}><option value="change">Add / remove units</option><option value="set">Set exact count</option></Select>
              <Input label={adj.mode === 'set' ? 'New stock count' : 'Units (+/−)'} inputMode="numeric" value={adj.quantity} onChange={(e) => setAdj({ ...adj, quantity: e.target.value.replace(/[^\d-]/g, '') })} placeholder={adj.mode === 'set' ? '0' : 'e.g. 24 or -2'} />
              <Select label="Reason" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })}>
                <option value="restock">Restock</option><option value="adjustment">Adjustment</option><option value="correction">Stock-take correction</option><option value="damage">Damaged / expired</option><option value="return">Customer return</option>
              </Select>
              <Input label="Note" optional value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} maxLength={255} />
            </div>
            {adj.quantity !== '' && <p className={preview < 0 ? 'text-sm font-semibold text-[#9B2C2C]' : 'text-sm text-mist'}>New stock will be <strong>{preview}</strong>{preview < 0 && ' — stock cannot go below zero'}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
