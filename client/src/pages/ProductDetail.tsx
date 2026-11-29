import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { storeApi } from '../api/store';
import type { ProductDetail as PD, Variant } from '../api/types';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import { EmptyState, ErrorState, Modal, Pagination, Skeleton, Spinner } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ProductRail, SectionHead, WishlistButton, productBadge } from '../components/product/ProductCard';
import { InfoStrip, Wrap } from '../components/layout/Sections';
import { cx, date, money } from '../lib/format';
import { ApiError } from '../api/client';

function Gallery({ images, name, badge }: { images: PD['images']; name: string; badge: ReturnType<typeof productBadge> }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  useEffect(() => setI(0), [images]);
  if (!images.length) return <div className="grid aspect-square place-items-center rounded-[22px] bg-ivory-deep text-mist">No image available</div>;
  return (
    <div className="lg:sticky lg:top-44">
      <div className="relative overflow-hidden rounded-[22px] border border-line bg-white">
        {badge && <span className={cx('absolute left-3 top-3 z-10 rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase', badge.className)}>{badge.label}</span>}
        <img src={images[i].url} alt={images[i].alt || name} className="aspect-square w-full object-contain" />
        <button onClick={() => setZoom(true)} className="absolute bottom-3 right-3 grid h-11 w-11 place-items-center rounded-full bg-white text-forest shadow-soft hover:bg-pink hover:text-white" aria-label="View larger image"><Icon name="expand" /></button>
      </div>
      {images.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto pb-1" role="tablist" aria-label="Product images">
          {images.map((im, idx) => (
            <button key={im.url + idx} role="tab" aria-selected={idx === i} aria-label={`Show image ${idx + 1}`} onClick={() => setI(idx)}
              className={cx('shrink-0 overflow-hidden rounded-xl border-2 bg-white transition', idx === i ? 'border-forest' : 'border-line opacity-80 hover:opacity-100')}>
              <img src={im.url} alt="" className="h-[70px] w-[70px] object-contain" />
            </button>
          ))}
        </div>
      )}
      <Modal open={zoom} onClose={() => setZoom(false)} title={name} size="lg"><img src={images[i].url} alt={images[i].alt || name} className="mx-auto max-h-[75vh] w-full object-contain" /></Modal>
    </div>
  );
}

function ReadMore({ html }: { html: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className={cx('prose-q relative overflow-hidden', !open && 'max-h-[120px]')}>
        {/* sanitised server-side */}
        <div dangerouslySetInnerHTML={{ __html: html }} />
        {!open && <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white to-transparent" />}
      </div>
      <button onClick={() => setOpen(!open)} className="mt-1 text-[15px] font-semibold text-[#1565C0] hover:underline">{open ? 'Show less' : '...Read More'}</button>
    </div>
  );
}

function InfoTabs({ p, storeName }: { p: PD; storeName: string }) {
  const tabs = [
    p.key_ingredients.length > 0 && { id: 'key', label: 'Key Ingredients' },
    p.usage_instructions && { id: 'use', label: 'How to Use' },
    p.suitable_for && { id: 'suit', label: 'Suitable For' },
    { id: 'why', label: `Why ${storeName}` },
    p.ingredients && { id: 'list', label: 'Ingredients List' },
  ].filter(Boolean) as { id: string; label: string }[];
  const [tab, setTab] = useState(tabs[0]?.id);
  useEffect(() => setTab(tabs[0]?.id), [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="rounded-[22px] border border-line bg-white" aria-label="Product information">
      <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line px-3" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={cx('relative whitespace-nowrap px-4 py-4 text-[15px] font-semibold transition', tab === t.id ? 'text-pink after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-pink' : 'text-forest/70 hover:text-forest')}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="p-5 sm:p-7" role="tabpanel">
        {tab === 'key' && (
          <div className="no-scrollbar flex gap-4 overflow-x-auto pb-1">
            {p.key_ingredients.map((k) => (
              <Link key={k.slug} to={`/ingredients/${k.slug}`} className="w-[250px] shrink-0 rounded-2xl bg-pink-wash p-5 transition hover:shadow-card">
                {k.image_url && <img src={k.image_url} alt="" className="h-16 w-16 rounded-full object-cover" />}
                <p className="mt-3 text-[16px] font-semibold text-forest">{k.name}</p>
                <p className="mt-1 line-clamp-4 text-[13px] leading-relaxed text-mist">{k.description}</p>
              </Link>
            ))}
          </div>
        )}
        {tab === 'use' && <p className="whitespace-pre-line text-[15px] leading-relaxed text-forest/80">{p.usage_instructions}</p>}
        {tab === 'suit' && <p className="text-[15px] leading-relaxed text-forest/80">{p.suitable_for}</p>}
        {tab === 'why' && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {['Dermatologist reviewed and clinically tested', 'Gentle formulas without harsh additives', 'Cruelty free — never tested on animals', 'Clear ingredient lists on every product'].map((t) => (
              <li key={t} className="flex items-start gap-3 text-[15px] text-forest/80"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-pink text-white"><Icon name="check" className="h-3.5 w-3.5" /></span>{t}</li>
            ))}
          </ul>
        )}
        {tab === 'list' && <><p className="text-[14px] leading-relaxed text-forest/80">{p.ingredients}</p><p className="mt-3 text-xs text-mist">Ingredient lists may change; always check the product packaging.</p></>}
      </div>
    </section>
  );
}

function Faqs({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!items.length) return null;
  return (
    <section aria-labelledby="pfaq-h">
      <h2 id="pfaq-h" className="mb-4 text-[24px] font-bold text-forest">FAQs</h2>
      <ul className="divide-y divide-line rounded-[22px] border border-line bg-white">
        {items.map((f, i) => (
          <li key={f.q}>
            <button className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-semibold text-forest" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
              {f.q}<span className={cx('text-xl text-pink transition', open === i && 'rotate-45')}>+</span>
            </button>
            {open === i && <p className="px-5 pb-5 text-[14px] leading-relaxed text-mist">{f.a}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Reviews({ slug, avg, count }: { slug: string; avg: number | null; count: number }) {
  const [page, setPage] = useState(1);
  const { data, loading } = useAsync(() => storeApi.reviews(slug, page), [slug, page]);
  return (
    <section id="reviews" aria-labelledby="reviews-h">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h2 id="reviews-h" className="text-[24px] font-bold text-forest">Reviews</h2>
        <Link to="/account/reviews" className="rounded-lg bg-black px-5 py-2.5 text-[13px] font-bold uppercase tracking-wide text-white hover:bg-pink">Rate product</Link>
      </div>
      {loading ? <Skeleton className="h-32" /> : data && data.items.length > 0 ? (
        <div className="grid gap-6 rounded-[22px] border border-line bg-white p-5 sm:p-7 lg:grid-cols-[260px_1fr]">
          <div>
            <p className="text-[44px] font-bold leading-none text-forest">{avg?.toFixed(1)}</p>
            <p className="mt-1 text-[#F29A1F]">{'★'.repeat(Math.round(avg || 0))}<span className="text-line">{'★'.repeat(5 - Math.round(avg || 0))}</span></p>
            <p className="mt-1 text-sm text-mist">Based on {count} review{count === 1 ? '' : 's'}</p>
            <div className="mt-5 space-y-2">
              {[5, 4, 3, 2, 1].map((s) => {
                const n = data.distribution[s] || 0;
                return (
                  <div key={s} className="flex items-center gap-3 text-[13px] text-mist">
                    <span className="w-8">{s} ★</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-ivory-deep"><div className="h-full rounded-full bg-[#F29A1F]" style={{ width: `${data.total ? (n / data.total) * 100 : 0}%` }} /></div>
                    <span className="w-6 text-right tabular-nums">{n}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div>
            <ul className="divide-y divide-line">
              {data.items.map((r) => (
                <li key={r.id} className="py-5 first:pt-0">
                  <div className="flex flex-wrap items-center gap-2"><span className="rounded bg-okgreen px-1.5 py-0.5 text-[12px] font-bold text-white">{r.rating} ★</span><p className="font-semibold text-forest">{r.title}</p></div>
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-forest/80">{r.body}</p>
                  <p className="mt-2 text-[13px] text-mist">{r.author} · {date(r.created_at)}{r.is_verified_purchase && <span className="ml-2 inline-flex items-center gap-1 text-okgreen"><Icon name="check" className="h-3.5 w-3.5" />Verified purchase</span>}</p>
                </li>
              ))}
            </ul>
            <div className="mt-4"><Pagination page={page} pages={Math.ceil(data.total / 10)} onPage={setPage} /></div>
          </div>
        </div>
      ) : (
        <p className="rounded-[22px] border border-line bg-white px-6 py-8 text-[15px] text-mist">Be the first to leave a review and share your experience!</p>
      )}
    </section>
  );
}

export default function ProductDetail() {
  const { slug = '' } = useParams();
  const { store } = useStore();
  const { add } = useCart();
  const nav = useNavigate();
  const { data: p, loading, error, reload } = useAsync(() => storeApi.product(slug), [slug]);
  const [variantId, setVariantId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState<'add' | 'buy' | null>(null);

  useEffect(() => {
    if (!p) return;
    setQty(1);
    setVariantId(p.has_variants ? (p.variants.find((v) => v.in_stock) || p.variants[0])?.id ?? null : null);
  }, [p]);

  const variant: Variant | null = useMemo(() => p?.variants.find((v) => v.id === variantId) || null, [p, variantId]);
  const price = variant ? variant.price : p?.price ?? 0;
  const compareAt = variant ? variant.compare_at : p?.compare_at ?? null;
  const stockStatus = variant ? variant.stock_status : p?.stock_status ?? 'out_of_stock';
  const maxQty = Math.max(variant ? variant.max_qty : p?.max_qty ?? 0, 1);
  const purchasable = stockStatus !== 'out_of_stock' && (!p?.has_variants || !!variant);

  const storeName = store?.settings.store.name || 'Qirevane';
  const jsonLd = p ? {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.sku, description: p.seo.description || p.short_description,
    image: p.images.map((i) => new URL(i.url, window.location.origin).href), brand: { '@type': 'Brand', name: storeName }, category: p.category.name,
    offers: (p.variants.length ? p.variants : [p]).map((v) => ({ '@type': 'Offer', priceCurrency: 'INR', price: (v.price / 100).toFixed(2), sku: v.sku, availability: v.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: `${window.location.origin}/products/${p.slug}` })),
    ...(p.rating_count > 0 && p.rating_avg ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating_avg.toFixed(1), reviewCount: p.rating_count } } : {}),
  } : null;
  useSeo(p ? { title: p.seo.title || `${p.name} — ${storeName}`, description: p.seo.description || p.short_description, canonical: p.seo.canonical_url, image: p.seo.og_image_url || p.images[0]?.url, type: 'product', jsonLd } : error ? { title: `Product not found — ${storeName}`, noindex: true } : null);

  if (loading) {
    return <Wrap className="grid gap-8 py-10 lg:grid-cols-[1fr_1.1fr_0.9fr]"><Skeleton className="aspect-square rounded-[22px]" /><div className="space-y-4"><Skeleton className="h-10 w-3/4" /><Skeleton className="h-5 w-1/2" /><Skeleton className="h-8 w-40" /><Skeleton className="h-28" /></div><Skeleton className="h-72 rounded-[22px]" /></Wrap>;
  }
  if (error instanceof ApiError && error.status === 404) {
    return <Wrap className="py-20"><EmptyState icon="search" title="This product isn’t available" body="It may have been removed or is not published yet." action={<Link to="/all-products" className="font-semibold text-pink underline">Browse all products</Link>} /></Wrap>;
  }
  if (error || !p) return <Wrap className="py-20"><ErrorState error={error} onRetry={reload} /></Wrap>;

  const sizeLabel = variant?.name || p.size_label;
  const onAdd = async () => { setBusy('add'); await add(p.id, qty, variant?.id ?? null); setBusy(null); };
  const onBuy = async () => { setBusy('buy'); const ok = await add(p.id, qty, variant?.id ?? null, { silent: true, openDrawer: false }); setBusy(null); if (ok) nav('/checkout'); };
  const taxNote = store?.settings.tax.enabled && store.settings.tax.inclusive ? 'Inclusive of all Taxes' : '';
  const sizeCards = p.has_variants ? p.variants : [{ id: 0, name: p.size_label || 'Standard', price: p.price, compare_at: p.compare_at, in_stock: p.in_stock, stock_status: p.stock_status } as unknown as Variant];

  const buyBox = (
    <div className="rounded-[22px] border border-line bg-white p-6 shadow-card">
      <p className="flex items-baseline gap-2"><span className="text-[26px] font-bold text-forest">{money(price)}</span>{compareAt && compareAt > price && <span className="text-[17px] font-semibold text-[#E53935]">{Math.round(((compareAt - price) / compareAt) * 100)}% off</span>}</p>
      {taxNote && <p className="text-[14px] text-mist">{taxNote}</p>}
      {p.rating_count > 0 && <p className="mt-1 text-[14px] text-forest/80"><span className="font-semibold">{p.rating_avg?.toFixed(1)}</span> <span className="text-[#F29A1F]">★</span> {p.rating_count} Reviews</p>}
      {sizeLabel && <p className="text-[14px] text-mist">{sizeLabel}</p>}
      {purchasable && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-[15px] font-semibold text-forest">Quantity:</span>
          <div className="flex items-center gap-1" role="group" aria-label="Quantity">
            <button onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1} className="grid h-8 w-8 place-items-center rounded border border-forest text-forest disabled:opacity-40" aria-label="Decrease quantity"><Icon name="minus" className="h-4 w-4" /></button>
            <span className="w-12 text-center text-[16px] font-semibold tabular-nums" aria-live="polite">{qty}</span>
            <button onClick={() => setQty(Math.min(maxQty, qty + 1))} disabled={qty >= maxQty} className="grid h-8 w-8 place-items-center rounded border border-forest text-forest disabled:opacity-40" aria-label="Increase quantity"><Icon name="plus" className="h-4 w-4" /></button>
          </div>
        </div>
      )}
      {purchasable ? (
        <div className="mt-5 space-y-3">
          <button onClick={onAdd} disabled={!!busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-black text-[16px] font-bold uppercase text-white transition hover:bg-pink disabled:opacity-70">
            {busy === 'add' ? <Spinner className="h-4 w-4" /> : <Icon name="cart" className="h-5 w-5" filled />}Add to cart
          </button>
          <button onClick={onBuy} disabled={!!busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-orange text-[16px] font-bold uppercase text-white transition hover:bg-orange-dark disabled:opacity-70">
            {busy === 'buy' ? <Spinner className="h-4 w-4" /> : <Icon name="bolt" className="h-5 w-5" />}Buy now
          </button>
        </div>
      ) : <p className="mt-5 rounded-lg bg-ivory-deep py-3 text-center font-semibold text-mist">Out of stock</p>}
      <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-[13px] text-mist">
        <span className="flex items-center gap-1.5"><Icon name="truck" className="h-4 w-4 text-pink" />Free shipping over ₹999</span>
        <WishlistButton product={p} />
      </div>
    </div>
  );

  return (
    <div className="pb-6">
      <Wrap className="pt-6">
        <nav aria-label="Breadcrumb" className="text-[14px] text-mist">
          <ol className="flex flex-wrap items-center gap-2">
            <li><Link to="/" className="font-semibold text-forest hover:text-pink">Home</Link></li><li aria-hidden>/</li>
            {p.is_combo && <><li><Link to="/combos" className="hover:text-pink">Combos</Link></li><li aria-hidden>/</li></>}
            {!p.is_combo && <><li><Link to={`/collections/${p.category.slug}`} className="hover:text-pink">{p.category.name}</Link></li><li aria-hidden>/</li></>}
            <li className="truncate text-forest" aria-current="page">{p.name}</li>
          </ol>
        </nav>
      </Wrap>

      <Wrap className="grid gap-8 py-6 lg:grid-cols-[1fr_1.1fr_0.85fr]">
        <Gallery images={p.images} name={p.name} badge={productBadge(p)} />

        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-snug text-forest sm:text-[28px]">{p.name}{sizeLabel ? ` – ${sizeLabel}` : ''}</h1>
          {p.tagline && <p className="mt-2 text-[16px] font-semibold text-mist">{p.tagline}</p>}
          {p.rating_count > 0 && <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-[15px]"><span className="rounded bg-okgreen px-1.5 py-0.5 text-[13px] font-bold text-white">{p.rating_avg?.toFixed(1)} ★</span><span className="text-forest/80 underline-offset-2 hover:underline">{p.rating_count} Reviews</span></a>}
          {sizeLabel && <p className="mt-3 text-[15px] text-forest/80">Net content: <span className="font-semibold text-forest">{sizeLabel}</span></p>}
          <p className="mt-3 flex flex-wrap items-baseline gap-3">
            <span className="text-[28px] font-bold text-forest">{money(price)}</span>
            {compareAt && compareAt > price && <><span className="text-[15px] text-mist line-through">M.R.P: {money(compareAt)}</span><span className="text-[18px] font-semibold text-[#E53935]">{Math.round(((compareAt - price) / compareAt) * 100)}% off</span></>}
          </p>

          <fieldset className="mt-6">
            <legend className="mb-3 text-[18px] font-semibold text-forest">Select Size</legend>
            <div className="flex flex-wrap gap-3">
              {sizeCards.map((v) => {
                const selected = p.has_variants ? v.id === variantId : true;
                return (
                  <label key={v.id} className={cx('min-w-[170px] cursor-pointer rounded-2xl border-2 bg-white px-4 py-3 transition', selected ? 'border-forest bg-ivory-deep/60' : 'border-line hover:border-forest/50', !v.in_stock && 'opacity-50')}>
                    <input type="radio" name="variant" className="sr-only" checked={selected} disabled={!p.has_variants} onChange={() => { setVariantId(v.id); setQty(1); }} />
                    <span className="block text-[15px] font-semibold text-forest">{v.name}</span>
                    <span className="block text-[17px] font-bold text-forest">{money(v.price)}</span>
                    {v.compare_at && v.compare_at > v.price && <span className="block text-[12px]"><span className="text-mist line-through">M.R.P: {money(v.compare_at)}</span> <span className="font-semibold text-[#E53935]">{Math.round(((v.compare_at - v.price) / v.compare_at) * 100)}% off</span></span>}
                    <span className={cx('block text-[13px] italic', v.in_stock ? 'text-okgreen' : 'text-[#E53935]')}>{v.in_stock ? (v.stock_status === 'low_stock' ? 'Only a few left' : 'In Stock') : 'Out of stock'}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-6 lg:hidden">{buyBox}</div>

          {p.combo_items.length > 0 && (
            <section className="mt-8" aria-labelledby="kit-h">
              <h2 id="kit-h" className="mb-3 text-[20px] font-bold text-forest">What’s in the kit</h2>
              <ul className="space-y-2.5">
                {p.combo_items.map((c) => (
                  <li key={c.id}>
                    <Link to={`/products/${c.slug}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-2.5 pr-4 hover:border-pink">
                      {c.image_url && <img src={c.image_url} alt="" className="h-14 w-14 rounded-xl object-contain" />}
                      <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-forest">{c.name}</span><span className="block truncate text-[13px] text-mist">{c.short_description}</span></span>
                      <span className="text-sm font-semibold text-mist">×{c.quantity}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-8" aria-labelledby="desc-h">
            <h2 id="desc-h" className="mb-3 text-[20px] font-bold text-forest">Product Description</h2>
            {p.description_html ? <ReadMore html={p.description_html} /> : <p className="text-[15px] text-mist">{p.short_description}</p>}
          </section>

          {p.key_benefits.length > 0 && (
            <section className="mt-6" aria-labelledby="benefits-h">
              <h2 id="benefits-h" className="mb-3 text-[18px] font-bold text-forest">Key Benefits</h2>
              <ul className="space-y-2">{p.key_benefits.map((b) => <li key={b} className="flex items-start gap-2.5 text-[15px] text-forest/80"><Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-okgreen" />{b}</li>)}</ul>
            </section>
          )}
        </div>

        <aside className="hidden lg:block"><div className="sticky top-44">{buyBox}</div></aside>
      </Wrap>

      <Wrap className="space-y-12">
        <InfoTabs p={p} storeName={storeName} />
        <Faqs items={p.faqs} />
        <Reviews slug={p.slug} avg={p.rating_avg} count={p.rating_count} />
        {p.in_combos.length > 0 && <section><SectionHead title="Save More With Combos" subtitle="This product is also part of these kits." href="/combos" /><ProductRail products={p.in_combos} /></section>}
        {p.related.length > 0 && <section><SectionHead title="Related Products" /><ProductRail products={p.related} /></section>}
        {store?.disclaimer && store.disclaimer.items.length > 0 && (
          <section className="rounded-[22px] border border-line bg-white p-6 sm:p-7" aria-labelledby="disc-h">
            <h2 id="disc-h" className="mb-3 text-[13px] font-bold uppercase tracking-[0.16em] text-forest">{store.disclaimer.title || 'Disclaimer'}</h2>
            <ul className="grid gap-x-8 gap-y-1.5 text-[14px] text-mist md:grid-cols-2">{store.disclaimer.items.map((d) => <li key={d}>• {d}</li>)}</ul>
          </section>
        )}
        <InfoStrip title="Additional information" />
      </Wrap>
    </div>
  );
}

