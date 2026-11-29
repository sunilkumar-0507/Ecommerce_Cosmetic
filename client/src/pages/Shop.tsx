import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { storeApi, type ListParams } from '../api/store';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useStore } from '../context/StoreContext';
import { EmptyState, ErrorState, Pagination } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ProductGrid } from '../components/product/ProductCard';
import { BannerSlide, PageTitle, Wrap } from '../components/layout/Sections';
import { cx } from '../lib/format';

export type ListingPreset = 'all' | 'combos' | 'offers' | 'new' | 'bestsellers' | 'category' | 'ingredient';

const PRESETS: Record<Exclude<ListingPreset, 'category' | 'ingredient'>, { title: string; params: ListParams; description: string }> = {
  all: { title: 'All Products', params: {}, description: 'Browse our full range of skin care, hair care, body care and combos.' },
  combos: { title: 'Combos', params: { kind: 'combo' }, description: 'Curated kits that bundle complete routines at a better price.' },
  offers: { title: 'Offers', params: { flag: 'sale' }, description: 'Limited-period prices on our bestsellers and combos.' },
  new: { title: 'New Launches', params: { flag: 'new' }, description: 'The newest additions to our range.' },
  bestsellers: { title: 'Best Sellers', params: { flag: 'bestseller' }, description: 'Our customers’ favourites.' },
};

const SORTS = [
  { v: 'featured', l: 'Featured' }, { v: 'popular', l: 'Popularity' }, { v: 'newest', l: 'Newest first' }, { v: 'discount', l: 'Discount' },
  { v: 'price_asc', l: 'Price: Low to High' }, { v: 'price_desc', l: 'Price: High to Low' }, { v: 'rating', l: 'Top rated' }, { v: 'name', l: 'Name: A to Z' },
];
const VIEWS = [{ v: '', l: 'All' }, { v: 'combos', l: 'Combos' }, { v: 'offers', l: 'Offers' }];

export default function Shop({ preset = 'all' }: { preset?: ListingPreset }) {
  const { slug } = useParams();
  const [sp, setSp] = useSearchParams();
  const { store } = useStore();
  const storeName = store?.settings.store.name || 'Qirevane';

  const category = useAsync(() => (preset === 'category' && slug ? storeApi.category(slug) : Promise.resolve(null)), [preset, slug]);
  const ingredient = useAsync(() => (preset === 'ingredient' && slug ? storeApi.ingredient(slug) : Promise.resolve(null)), [preset, slug]);
  const offerBanners = useAsync(() => (preset === 'offers' ? storeApi.banners('offers') : Promise.resolve({ items: [] })), [preset]);

  const view = sp.get('view') || '';
  const params: ListParams = useMemo(() => {
    const base: ListParams = preset === 'category' ? { category: slug } : preset === 'ingredient' ? { ingredient: slug } : { ...PRESETS[preset].params };
    // Legacy /shop?flag=… links keep working.
    if (sp.get('flag') && !base.flag) base.flag = sp.get('flag')!;
    if (view === 'combos') base.kind = 'combo';
    if (view === 'offers') base.flag = 'sale';
    return { ...base, q: sp.get('q') || undefined, sort: sp.get('sort') || undefined, page: Number(sp.get('page') || 1), limit: 24 };
  }, [preset, slug, sp, view]);
  const { data, loading, error, reload } = useAsync(() => storeApi.products(params), [JSON.stringify(params)]);

  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(sp);
    if (v == null || v === '') next.delete(k); else next.set(k, v);
    if (k !== 'page') next.delete('page');
    setSp(next, { replace: k !== 'page' });
  };
  const onPage = (p: number) => { setParam('page', String(p)); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const cat = category.data;
  const ing = ingredient.data;
  const q = sp.get('q');
  const title = q ? `Search results for “${q}”` : cat ? cat.name : ing ? ing.name : preset === 'category' || preset === 'ingredient' ? '' : PRESETS[preset].title;
  const description = cat?.description || ing?.description || (preset !== 'category' && preset !== 'ingredient' ? PRESETS[preset].description : '');
  useSeo({ title: `${cat?.seo_title || title || 'Shop'} — ${storeName}`, description: cat?.seo_description || description, noindex: !!q, image: cat?.image_url || ing?.image_url });

  if ((preset === 'category' && category.error) || (preset === 'ingredient' && ingredient.error)) {
    return <Wrap className="py-20"><EmptyState icon="search" title="Page not found" body="This collection may have moved or is no longer available." action={<Link to="/all-products" className="font-semibold text-pink underline">Browse all products</Link>} /></Wrap>;
  }

  const crumbs = [
    ...(cat?.parent ? [{ label: cat.parent.name, to: `/collections/${cat.parent.slug}` }] : []),
    ...(ing ? [{ label: 'Ingredients', to: '/ingredients' }] : []),
    { label: title || '…' },
  ];
  const showViews = preset === 'all' || preset === 'category';

  return (
    <Wrap className="pb-10">
      <PageTitle title={title || ' '} crumbs={crumbs}>
        <label className="relative flex h-12 min-w-[230px] items-center rounded-xl border-2 border-forest bg-white pl-4 pr-10 text-[15px] font-semibold text-forest">
          <span className="sr-only">Sort by</span>
          <select value={sp.get('sort') || 'featured'} onChange={(e) => setParam('sort', e.target.value === 'featured' ? null : e.target.value)} className="h-full w-full cursor-pointer appearance-none bg-transparent focus:outline-none">
            {SORTS.map((s) => <option key={s.v} value={s.v}>{s.v === 'featured' ? 'Sort By' : s.l}</option>)}
          </select>
          <Icon name="refresh" className="pointer-events-none absolute right-3 h-5 w-5 rotate-90" />
        </label>
      </PageTitle>

      {ing && (
        <div className="mb-6 flex flex-col gap-5 rounded-[22px] bg-pink-wash p-5 sm:flex-row sm:items-center">
          {ing.image_url && <img src={ing.image_url} alt="" className="h-24 w-24 shrink-0 rounded-full object-cover" />}
          <p className="text-[15px] leading-relaxed text-forest/80">{ing.description}</p>
        </div>
      )}
      {!ing && description && !q && <p className="-mt-1 mb-5 max-w-3xl text-[15px] text-mist">{description}</p>}
      {cat && cat.children.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2">{cat.children.map((c) => <Link key={c.slug} to={`/collections/${c.slug}`} className="rounded-full border border-forest/20 bg-white px-4 py-1.5 text-sm font-medium text-forest hover:border-pink hover:text-pink">{c.name}</Link>)}</div>
      )}

      {preset === 'offers' && (offerBanners.data?.items.length || 0) > 0 && (
        <div className="mb-8 grid gap-5 md:grid-cols-2">{offerBanners.data!.items.map((b) => <BannerSlide key={b.id} b={b} tall={false} />)}</div>
      )}

      {showViews && (
        <div className="mb-6 flex flex-wrap gap-3" role="tablist" aria-label="Filter products">
          {VIEWS.map((v) => (
            <button key={v.l} role="tab" aria-selected={view === v.v} onClick={() => setParam('view', v.v || null)}
              className={cx('h-11 rounded-full px-6 text-[14px] font-medium uppercase tracking-wide transition', view === v.v ? 'bg-[#FF8FA8] text-white shadow-pink' : 'border border-forest/25 bg-white text-forest hover:border-pink')}>
              {v.l}
            </button>
          ))}
        </div>
      )}

      {error ? <ErrorState error={error} onRetry={reload} />
        : !loading && data && data.items.length === 0 ? (
          <EmptyState icon="search" title="No products found" body={q ? 'Try a different search term.' : 'Nothing here yet — check back soon.'} action={<Link to="/all-products" className="font-semibold text-pink underline">Browse all products</Link>} />
        ) : (
          <div className="bg-rail rounded-[28px] p-3 sm:p-6">
            <p className="mb-4 px-1 text-sm font-medium text-forest/70" aria-live="polite">{loading ? 'Loading…' : `${data?.total ?? 0} product${data?.total === 1 ? '' : 's'}`}</p>
            <ProductGrid products={data?.items} loading={loading} skeletons={8} />
          </div>
        )}
      {data && <div className="mt-10"><Pagination page={data.page} pages={data.pages} onPage={onPage} /></div>}
    </Wrap>
  );
}
