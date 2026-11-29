import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { adminApi, type AdminProductRow } from '../api';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, ButtonLink, ConfirmDialog, ErrorState, Pagination } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { FilterSelect, PageHeader, SearchInput, Table, Td, Th } from '../components/kit';
import { StatusBadge } from '../../pages/account/OrderParts';
import { date, money } from '../../lib/format';

function StockCell({ p }: { p: AdminProductRow }) {
  if (p.stock_quantity <= 0) return <Badge tone="danger">Out of stock</Badge>;
  if (p.stock_quantity <= p.low_stock_threshold_effective) return <Badge tone="warn">{p.stock_quantity} · low</Badge>;
  return <span className="tabular-nums">{p.stock_quantity}</span>;
}

export default function Products({ kind }: { kind?: 'combo' } = {}) {
  const [sp, setSp] = useSearchParams();
  const { can } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const q = { kind, q: sp.get('q') || undefined, status: sp.get('status') || undefined, stock: sp.get('stock') || undefined, category_id: sp.get('category_id') || undefined, sort: sp.get('sort') || 'updated', dir: sp.get('dir') || 'desc', page: Number(sp.get('page') || 1) };
  const { data, loading, error, reload } = useAsync(() => adminApi.products(q), [sp.toString(), kind]);
  const cats = useAsync(() => adminApi.categories(), []);
  const [sel, setSel] = useState<number[]>([]);
  const [confirm, setConfirm] = useState<{ kind: 'delete'; p: AdminProductRow } | { kind: 'bulk'; action: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); setSel([]); };
  const sortBy = (col: string) => { const n = new URLSearchParams(sp); n.set('dir', q.sort === col && q.dir === 'desc' ? 'asc' : 'desc'); n.set('sort', col); setSp(n); };
  const SortTh = ({ col, children }: { col: string; children: React.ReactNode }) => (
    <Th><button onClick={() => sortBy(col)} className="inline-flex items-center gap-1 uppercase hover:text-forest" aria-label={`Sort by ${children}`}>{children}{q.sort === col && <Icon name={q.dir === 'asc' ? 'chevron-up' : 'chevron-down'} className="h-3 w-3" />}</button></Th>
  );

  const doBulk = async (action: string) => {
    setBusy(true);
    try {
      const r = await adminApi.bulkProducts(sel, action);
      toast(`${r.updated} product${r.updated === 1 ? '' : 's'} updated`);
      r.skipped.forEach((s) => toast(`Skipped: ${s.reason}`, 'error'));
      setSel([]); reload();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); setConfirm(null); }
  };

  const items = data?.items || [];
  const allSel = items.length > 0 && items.every((p) => sel.includes(p.id));

  return (
    <div>
      <PageHeader title={kind === 'combo' ? 'Combos' : 'Products'} crumbs={[{ label: kind === 'combo' ? 'Combos' : 'Products' }]}
        subtitle={kind === 'combo' ? 'Kits that bundle several products at one price. They appear on the Combos page and in the Combos menu.' : 'Published products appear on the storefront immediately — no rebuild needed.'}
        actions={can('products.write') && (kind === 'combo'
          ? <ButtonLink to="/admin/products/new?combo=1" size="sm"><Icon name="plus" className="h-4 w-4" />Add combo</ButtonLink>
          : <ButtonLink to="/admin/products/new" size="sm"><Icon name="plus" className="h-4 w-4" />Add product</ButtonLink>)} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={q.q || ''} onChange={(v) => set('q', v)} placeholder="Search name, SKU or slug" />
        <FilterSelect label="Status" value={q.status || ''} onChange={(v) => set('status', v)} options={[{ value: '', label: 'All statuses' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }, { value: 'archived', label: 'Archived' }]} />
        <FilterSelect label="Stock" value={q.stock || ''} onChange={(v) => set('stock', v)} options={[{ value: '', label: 'Any stock' }, { value: 'low', label: 'Low stock' }, { value: 'out', label: 'Out of stock' }]} />
        <FilterSelect label="Category" value={q.category_id || ''} onChange={(v) => set('category_id', v)} options={[{ value: '', label: 'All categories' }, ...(cats.data?.items || []).map((c) => ({ value: String(c.id), label: c.parent_name ? `${c.parent_name} › ${c.name}` : c.name }))]} />
      </div>

      {sel.length > 0 && can('products.write') && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-forest px-4 py-3 text-sm text-ivory">
          <span className="mr-2 font-semibold">{sel.length} selected</span>
          {['publish', 'unpublish', 'feature', 'unfeature'].map((a) => <button key={a} disabled={busy} onClick={() => doBulk(a)} className="rounded-full bg-ivory/10 px-3 py-1.5 capitalize hover:bg-ivory/20">{a}</button>)}
          {can('products.delete') && <button onClick={() => setConfirm({ kind: 'bulk', action: 'archive' })} className="rounded-full bg-ivory/10 px-3 py-1.5 hover:bg-ivory/20">Archive</button>}
          <button onClick={() => setSel([])} className="ml-auto text-ivory/70 underline">Clear</button>
        </div>
      )}

      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={8} loading={loading} empty={!loading && !items.length ? 'No products match these filters.' : null}
          head={<tr>
            <Th className="w-10"><input type="checkbox" aria-label="Select all on this page" checked={allSel} onChange={() => setSel(allSel ? [] : items.map((p) => p.id))} className="accent-forest" /></Th>
            <SortTh col="name">Product</SortTh><Th>Status</Th><SortTh col="price">Price</SortTh><SortTh col="stock">Stock</SortTh><Th>Category</Th><SortTh col="updated">Updated</SortTh><Th className="text-right">Actions</Th>
          </tr>}>
          {items.map((p) => (
            <tr key={p.id} className="hover:bg-ivory/50">
              <Td><input type="checkbox" aria-label={`Select ${p.name}`} checked={sel.includes(p.id)} onChange={() => setSel((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))} className="accent-forest" /></Td>
              <Td>
                <Link to={`/admin/products/${p.id}`} className="flex items-center gap-3">
                  {p.image_url ? <img src={p.image_url} alt="" className="h-11 w-10 rounded-md bg-ivory-deep object-cover" /> : <span className="h-11 w-10 rounded-md bg-ivory-deep" />}
                  <span className="min-w-0"><span className="block truncate font-semibold text-forest hover:underline">{p.name}</span><span className="text-xs text-mist">{p.sku}{p.has_variants ? ' · sizes' : ''}{p.is_combo ? ` · combo of ${p.combo_item_count}` : ''}{p.is_featured ? ' · featured' : ''}{p.badge ? ` · ${p.badge}` : ''} · {p.units_sold} sold</span></span>
                </Link>
              </Td>
              <Td><StatusBadge status={p.status} /></Td>
              <Td>{money(p.effective_price)}{p.effective_price < p.regular_price_paise && <span className="ml-1 text-xs text-mist line-through">{money(p.regular_price_paise)}</span>}</Td>
              <Td><StockCell p={p} /></Td>
              <Td className="text-mist">{p.category_name}</Td>
              <Td className="text-mist">{date(p.updated_at)}</Td>
              <Td className="text-right">
                <div className="flex justify-end gap-1">
                  {p.status === 'published' && <a href={`/products/${p.slug}`} target="_blank" rel="noopener" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory" aria-label={`View ${p.name} on storefront`}><Icon name="eye" className="h-4 w-4" /></a>}
                  {can('products.write') && <button onClick={async () => { try { const r = await adminApi.duplicateProduct(p.id); toast('Duplicated as draft'); nav(`/admin/products/${r.id}`); } catch (e) { toast((e as Error).message, 'error'); } }} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory" aria-label={`Duplicate ${p.name}`}><Icon name="copy" className="h-4 w-4" /></button>}
                  {can('products.delete') && <button onClick={() => setConfirm({ kind: 'delete', p })} className="grid h-8 w-8 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label={`Delete ${p.name}`}><Icon name="trash" className="h-4 w-4" /></button>}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <div className="mt-6 flex items-center justify-between"><p className="text-sm text-mist">{data.total} products</p><Pagination page={data.page} pages={data.pages} onPage={(n) => set('page', String(n))} /></div>}

      <ConfirmDialog open={confirm?.kind === 'delete'} title="Delete product?" tone="danger" confirmLabel="Delete permanently" loading={busy}
        body={<>This permanently deletes <strong>{confirm?.kind === 'delete' && confirm.p.name}</strong>. Products that appear in orders can’t be deleted — archive them instead.</>}
        onClose={() => setConfirm(null)}
        onConfirm={async () => { if (confirm?.kind !== 'delete') return; setBusy(true); try { await adminApi.deleteProduct(confirm.p.id); toast('Product deleted'); reload(); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); setConfirm(null); } }} />
      <ConfirmDialog open={confirm?.kind === 'bulk'} title={`Archive ${sel.length} product(s)?`} confirmLabel="Archive" loading={busy} body="Archived products are hidden from the storefront but kept for order history." onClose={() => setConfirm(null)} onConfirm={() => doBulk('archive')} />
    </div>
  );
}
