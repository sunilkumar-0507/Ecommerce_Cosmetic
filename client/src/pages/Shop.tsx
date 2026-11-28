import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { storeApi, type ListParams } from '../api/store';
import type { AttrType, Facets } from '../api/types';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useStore } from '../context/StoreContext';
import { Button, Checkbox, Container, Drawer, EmptyState, ErrorState, Pagination, Select } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ProductGrid } from '../components/product/ProductCard';
import { cx } from '../lib/format';

const ATTR_LABELS: Record<AttrType, string> = { skin_type: 'Skin type', hair_type: 'Hair type', benefit: 'Benefits', preference: 'Preferences' };
const ATTRS: AttrType[] = ['benefit', 'skin_type', 'hair_type', 'preference'];
const FLAG_LABELS: Record<string, string> = { bestseller: 'Bestsellers', new: 'New arrivals', featured: 'Featured', sale: 'On sale' };
const SORTS = [
  { v: 'featured', l: 'Featured' }, { v: 'popular', l: 'Most popular' }, { v: 'newest', l: 'Newest' },
  { v: 'price_asc', l: 'Price: low to high' }, { v: 'price_desc', l: 'Price: high to low' }, { v: 'rating', l: 'Top rated' },
];

const list = (sp: URLSearchParams, k: string) => (sp.get(k) || '').split(',').filter(Boolean);

function FilterPanel({ facets, sp, setParam, toggle }: { facets: Facets | null; sp: URLSearchParams; setParam: (k: string, v: string | null) => void; toggle: (k: AttrType, v: string) => void }) {
  const [min, setMin] = useState(sp.get('min') || '');
  const [max, setMax] = useState(sp.get('max') || '');
  useEffect(() => { setMin(sp.get('min') || ''); setMax(sp.get('max') || ''); }, [sp]);
  const applyPrice = (e: React.FormEvent) => { e.preventDefault(); setParam('min', min || null); setParam('max', max || null); };

  return (
    <div className="space-y-8">
      <Checkbox label="In stock only" checked={sp.get('in_stock') === '1'} onChange={(v) => setParam('in_stock', v ? '1' : null)} />
      {ATTRS.map((t) => {
        const opts = facets?.[t] || [];
        if (!opts.length) return null;
        const selected = list(sp, t);
        return (
          <fieldset key={t}>
            <legend className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-forest">{ATTR_LABELS[t]}</legend>
            <div className="space-y-2.5">
              {opts.map((o) => <Checkbox key={o.value} checked={selected.includes(o.value)} onChange={() => toggle(t, o.value)} label={<>{o.label} <span className="text-mist">({o.count})</span></>} />)}
            </div>
          </fieldset>
        );
      })}
      <form onSubmit={applyPrice}>
        <fieldset>
          <legend className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-forest">Price (₹)</legend>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="pmin">Minimum price</label>
            <input id="pmin" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} placeholder={facets ? String(Math.floor(facets.price.min / 100)) : 'Min'} className="h-10 w-full rounded-lg border border-line bg-white/70 px-3 text-sm focus:border-forest focus:outline-none" />
            <span className="text-mist">–</span>
            <label className="sr-only" htmlFor="pmax">Maximum price</label>
            <input id="pmax" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} placeholder={facets ? String(Math.ceil(facets.price.max / 100)) : 'Max'} className="h-10 w-full rounded-lg border border-line bg-white/70 px-3 text-sm focus:border-forest focus:outline-none" />
          </div>
          <Button type="submit" variant="secondary" size="sm" className="mt-3">Apply price</Button>
        </fieldset>
      </form>
    </div>
  );
}

export default function Shop() {
  const { slug } = useParams();
  const [sp, setSp] = useSearchParams();
  const { store } = useStore();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const category = useAsync(() => (slug ? storeApi.category(slug) : Promise.resolve(null)), [slug]);

  const params: ListParams = useMemo(() => ({
    category: slug, q: sp.get('q') || undefined, sort: sp.get('sort') || undefined, page: Number(sp.get('page') || 1),
    min: sp.get('min') || undefined, max: sp.get('max') || undefined, flag: sp.get('flag') || undefined, in_stock: sp.get('in_stock') === '1',
    benefit: list(sp, 'benefit'), skin_type: list(sp, 'skin_type'), hair_type: list(sp, 'hair_type'), preference: list(sp, 'preference'), limit: 12,
  }), [slug, sp]);
  const { data, loading, error, reload } = useAsync(() => storeApi.products(params), [JSON.stringify(params)]);

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(sp);
    if (v == null || v === '') next.delete(k); else next.set(k, v);
    if (k !== 'page') next.delete('page');
    setSp(next, { replace: k !== 'page' });
  };
  const toggle = (k: AttrType, v: string) => {
    const cur = list(sp, k);
    setParam(k, (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).join(',') || null);
  };
  const onPage = (p: number) => { setParam('page', String(p)); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const labelFor = (t: AttrType, v: string) => data?.facets[t].find((o) => o.value === v)?.label || v;
  const chips: { label: string; clear: () => void }[] = [
    ...(sp.get('q') ? [{ label: `“${sp.get('q')}”`, clear: () => setParam('q', null) }] : []),
    ...(sp.get('flag') ? [{ label: FLAG_LABELS[sp.get('flag')!] || sp.get('flag')!, clear: () => setParam('flag', null) }] : []),
    ...ATTRS.flatMap((t) => list(sp, t).map((v) => ({ label: labelFor(t, v), clear: () => toggle(t, v) }))),
    ...(sp.get('min') || sp.get('max') ? [{ label: `₹${sp.get('min') || 0} – ₹${sp.get('max') || '∞'}`, clear: () => { const n = new URLSearchParams(sp); n.delete('min'); n.delete('max'); n.delete('page'); setSp(n); } }] : []),
    ...(sp.get('in_stock') === '1' ? [{ label: 'In stock', clear: () => setParam('in_stock', null) }] : []),
  ];
  const clearAll = () => { const n = new URLSearchParams(); if (sp.get('sort')) n.set('sort', sp.get('sort')!); setSp(n); };

  const cat = category.data;
  const storeName = store?.settings.store.name || 'Qirevane';
  const title = cat ? cat.name : sp.get('q') ? `Search: ${sp.get('q')}` : sp.get('flag') ? FLAG_LABELS[sp.get('flag')!] || 'Shop' : 'Shop all';
  useSeo({ title: `${cat?.seo_title || title} — ${storeName}`, description: cat?.seo_description || cat?.description || `Browse ${title.toLowerCase()} from ${storeName}.`, noindex: !!sp.get('q'), image: cat?.image_url });

  if (slug && category.error) {
    return <Container className="py-20"><EmptyState icon="search" title="Collection not found" body="This collection may have moved or is no longer available." action={<Link to="/shop" className="font-semibold text-forest underline">Browse all products</Link>} /></Container>;
  }

  return (
    <div>
      <div className="border-b border-line bg-sage-wash">
        <Container className="py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="mb-4 text-[13px] text-mist">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li><Link to="/" className="hover:text-forest">Home</Link></li>
              <li aria-hidden>/</li>
              {cat?.parent && <><li><Link to={`/collections/${cat.parent.slug}`} className="hover:text-forest">{cat.parent.name}</Link></li><li aria-hidden>/</li></>}
              <li className="text-forest" aria-current="page">{title}</li>
            </ol>
          </nav>
          <h1 className="font-serif text-4xl font-light text-forest sm:text-5xl">{title}</h1>
          {cat?.description && <p className="mt-3 max-w-2xl text-[15px] text-mist">{cat.description}</p>}
          {cat && cat.children.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {cat.children.map((c) => <Link key={c.slug} to={`/collections/${c.slug}`} className="rounded-full border border-forest/20 bg-white/60 px-4 py-1.5 text-sm text-forest hover:border-forest">{c.name}</Link>)}
            </div>
          )}
        </Container>
      </div>

      <Container className="py-8 sm:py-10">
        <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
          <aside className="hidden lg:block" aria-label="Filters">
            <FilterPanel facets={data?.facets || null} sp={sp} setParam={setParam} toggle={toggle} />
          </aside>

          <div className="min-w-0">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-mist" aria-live="polite">{loading ? 'Loading…' : `${data?.total ?? 0} product${data?.total === 1 ? '' : 's'}`}</p>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setFiltersOpen(true)}><Icon name="filter" className="h-4 w-4" />Filters{chips.length ? ` (${chips.length})` : ''}</Button>
                <Select aria-label="Sort by" value={sp.get('sort') || 'featured'} onChange={(e) => setParam('sort', e.target.value === 'featured' ? null : e.target.value)} className="w-48">
                  {SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
                </Select>
              </div>
            </div>

            {chips.length > 0 && (
              <div className="mb-6 flex flex-wrap items-center gap-2" aria-label="Active filters">
                {chips.map((c) => (
                  <button key={c.label} onClick={c.clear} className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3 py-1.5 text-[13px] text-ivory hover:bg-forest-soft" aria-label={`Remove filter ${c.label}`}>
                    {c.label}<Icon name="close" className="h-3.5 w-3.5" />
                  </button>
                ))}
                <button onClick={clearAll} className="ml-1 text-[13px] font-semibold text-forest underline underline-offset-2">Clear all</button>
              </div>
            )}

            {error ? <ErrorState error={error} onRetry={reload} />
              : !loading && data && data.items.length === 0 ? (
                <EmptyState icon="search" title="No products match" body={chips.length ? 'Try removing a filter or searching for something else.' : 'Nothing here yet — check back soon.'} action={chips.length ? <Button variant="secondary" onClick={clearAll}>Clear filters</Button> : <Link to="/shop" className="font-semibold text-forest underline">Browse all</Link>} />
              ) : (
                <ProductGrid products={data?.items} loading={loading} skeletons={6} className={cx('lg:grid-cols-3')} />
              )}

            {data && <div className="mt-12"><Pagination page={data.page} pages={data.pages} onPage={onPage} /></div>}
          </div>
        </div>
      </Container>

      <Drawer open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters" side="left"
        footer={<div className="flex gap-3"><Button variant="secondary" block onClick={clearAll}>Clear all</Button><Button block onClick={() => setFiltersOpen(false)}>Show {data?.total ?? ''} results</Button></div>}>
        <div className="p-5"><FilterPanel facets={data?.facets || null} sp={sp} setParam={setParam} toggle={toggle} /></div>
      </Drawer>
    </div>
  );
}
