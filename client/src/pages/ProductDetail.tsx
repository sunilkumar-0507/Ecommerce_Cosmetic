import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { storeApi } from '../api/store';
import type { ProductDetail as PD, Variant } from '../api/types';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import { Badge, Button, Container, EmptyState, ErrorState, Pagination, Price, QuantityStepper, Skeleton, Stars } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ProductGrid } from '../components/product/ProductCard';
import { cx, date, money } from '../lib/format';
import { ApiError } from '../api/client';

function Gallery({ images, name }: { images: PD['images']; name: string }) {
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [images]);
  if (!images.length) return <div className="grid aspect-[6/7] place-items-center rounded-3xl bg-ivory-deep text-mist">No image available</div>;
  return (
    <div className="lg:sticky lg:top-28">
      <div className="overflow-hidden rounded-3xl bg-ivory-deep"><img src={images[i].url} alt={images[i].alt || name} className="aspect-[6/7] w-full object-cover" /></div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto pb-1" role="tablist" aria-label="Product images">
          {images.map((im, idx) => (
            <button key={im.url} role="tab" aria-selected={idx === i} aria-label={`Show image ${idx + 1}`} onClick={() => setI(idx)}
              className={cx('shrink-0 overflow-hidden rounded-xl ring-2 transition', idx === i ? 'ring-forest' : 'ring-transparent opacity-70 hover:opacity-100')}>
              <img src={im.url} alt="" className="h-20 w-[70px] object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StockNote({ status }: { status: string }) {
  if (status === 'out_of_stock') return <p className="flex items-center gap-2 text-sm font-semibold text-clay-dark"><span className="h-2 w-2 rounded-full bg-clay" />Out of stock</p>;
  if (status === 'low_stock') return <p className="flex items-center gap-2 text-sm font-semibold text-[#7A5410]"><span className="h-2 w-2 rounded-full bg-[#D49A2A]" />Only a few left</p>;
  return <p className="flex items-center gap-2 text-sm text-moss"><span className="h-2 w-2 rounded-full bg-moss" />In stock, ready to ship</p>;
}

function Section({ title, children, defaultOpen }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="group border-b border-line py-5" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-lg text-forest">{title}<Icon name="plus" className="h-5 w-5 transition group-open:rotate-45" /></summary>
      <div className="mt-3 text-[15px] leading-relaxed text-mist">{children}</div>
    </details>
  );
}

function Reviews({ slug, avg, count }: { slug: string; avg: number | null; count: number }) {
  const [page, setPage] = useState(1);
  const { data, loading } = useAsync(() => storeApi.reviews(slug, page), [slug, page]);
  return (
    <section id="reviews" className="mt-20" aria-labelledby="reviews-h">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="reviews-h" className="font-serif text-3xl font-light text-forest">Customer reviews</h2>
          {count > 0 ? <div className="mt-2 flex items-center gap-3"><Stars value={avg} showCount={false} /><span className="text-sm text-mist">{avg?.toFixed(1)} out of 5 · {count} review{count === 1 ? '' : 's'}</span></div>
            : <p className="mt-2 text-sm text-mist">No reviews yet.</p>}
        </div>
        <p className="max-w-xs text-xs text-mist">Reviews come from customers with delivered orders and appear after moderation.</p>
      </div>
      {loading ? <Skeleton className="h-32" /> : data && data.items.length > 0 ? (
        <>
          <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
            <div className="space-y-2">
              {[5, 4, 3, 2, 1].map((s) => {
                const n = data.distribution[s] || 0;
                return (
                  <div key={s} className="flex items-center gap-3 text-[13px] text-mist">
                    <span className="w-8">{s}★</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ivory-deep"><div className="h-full bg-clay" style={{ width: `${data.total ? (n / data.total) * 100 : 0}%` }} /></div>
                    <span className="w-6 text-right tabular-nums">{n}</span>
                  </div>
                );
              })}
            </div>
            <ul className="divide-y divide-line">
              {data.items.map((r) => (
                <li key={r.id} className="py-6 first:pt-0">
                  <div className="flex flex-wrap items-center gap-3"><Stars value={r.rating} showCount={false} size="h-3.5 w-3.5" /><p className="font-semibold text-forest">{r.title}</p></div>
                  <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-charcoal/85">{r.body}</p>
                  <p className="mt-3 text-[13px] text-mist">{r.author} · {date(r.created_at)}{r.is_verified_purchase && <span className="ml-2 inline-flex items-center gap-1 text-moss"><Icon name="check" className="h-3.5 w-3.5" />Verified purchase</span>}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-6"><Pagination page={page} pages={Math.ceil(data.total / 10)} onPage={setPage} /></div>
        </>
      ) : (
        <div className="rounded-2xl bg-ivory-deep/60 px-6 py-8 text-sm text-mist">Bought this? You can review it from <Link to="/account/reviews" className="font-semibold text-forest underline">your account</Link> once your order is delivered.</div>
      )}
    </section>
  );
}

export default function ProductDetail() {
  const { slug = '' } = useParams();
  const { store } = useStore();
  const { add } = useCart();
  const { data: p, loading, error, reload } = useAsync(() => storeApi.product(slug), [slug]);
  const [variantId, setVariantId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!p) return;
    setQty(1);
    setVariantId(p.has_variants ? (p.variants.find((v) => v.in_stock) || p.variants[0])?.id ?? null : null);
  }, [p]);

  const variant: Variant | null = useMemo(() => p?.variants.find((v) => v.id === variantId) || null, [p, variantId]);
  const price = variant ? variant.price : p?.price ?? 0;
  const compareAt = variant ? variant.compare_at : p?.compare_at ?? null;
  const stockStatus = variant ? variant.stock_status : p?.stock_status ?? 'out_of_stock';
  const maxQty = variant ? variant.max_qty : p?.max_qty ?? 0;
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
    return <Container className="grid gap-10 py-10 lg:grid-cols-2"><Skeleton className="aspect-[6/7] rounded-3xl" /><div className="space-y-4"><Skeleton className="h-4 w-24" /><Skeleton className="h-12 w-3/4" /><Skeleton className="h-6 w-32" /><Skeleton className="h-24" /><Skeleton className="h-12 w-full rounded-full" /></div></Container>;
  }
  if (error instanceof ApiError && error.status === 404) {
    return <Container className="py-20"><EmptyState icon="search" title="This product isn’t available" body="It may have been removed or is not published yet." action={<Link to="/shop" className="font-semibold text-forest underline">Browse all products</Link>} /></Container>;
  }
  if (error || !p) return <Container className="py-20"><ErrorState error={error} onRetry={reload} /></Container>;

  const onAdd = async () => { setAdding(true); await add(p.id, qty, variant?.id ?? null); setAdding(false); };
  const shipping = store?.settings.shipping;
  const standard = shipping?.methods.find((m) => m.code === 'standard');
  const attr = p.attributes;
  const typeAttr = p.care_category === 'haircare' ? attr.hair_type : attr.skin_type;

  return (
    <>
      <Container className="pt-6">
        <nav aria-label="Breadcrumb" className="text-[13px] text-mist">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link to="/" className="hover:text-forest">Home</Link></li><li aria-hidden>/</li>
            <li><Link to={`/collections/${p.category.slug}`} className="hover:text-forest">{p.category.name}</Link></li><li aria-hidden>/</li>
            <li className="truncate text-forest" aria-current="page">{p.name}</li>
          </ol>
        </nav>
      </Container>

      <Container className="grid gap-10 py-8 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <Gallery images={p.images} name={p.name} />

        <div>
          <div className="flex flex-wrap gap-2">
            {p.flags.bestseller && <Badge tone="forest">Bestseller</Badge>}
            {p.flags.new_arrival && <Badge tone="sage">New</Badge>}
          </div>
          <h1 className="mt-3 font-serif text-[34px] font-light leading-tight text-forest sm:text-[44px]">{p.name}</h1>
          {p.rating_count > 0 && <a href="#reviews" className="mt-2 inline-block"><Stars value={p.rating_avg} count={p.rating_count} /></a>}
          <p className="mt-4 text-[15px] leading-relaxed text-mist">{p.short_description}</p>

          <div className="mt-6"><Price price={price} compareAt={compareAt} size="lg" /></div>
          {store?.settings.tax.enabled && store.settings.tax.inclusive && <p className="mt-1 text-xs text-mist">Inclusive of {store.settings.tax.label}</p>}

          {p.has_variants && (
            <fieldset className="mt-7">
              <legend className="mb-3 text-sm font-semibold text-forest">Size{variant && <span className="font-normal text-mist">: {variant.name}</span>}</legend>
              <div className="flex flex-wrap gap-2">
                {p.variants.map((v) => (
                  <label key={v.id} className={cx('cursor-pointer rounded-full border px-5 py-2.5 text-sm transition', v.id === variantId ? 'border-forest bg-forest text-ivory' : 'border-line bg-white/60 text-forest hover:border-forest', !v.in_stock && 'opacity-50 line-through')}>
                    <input type="radio" name="variant" className="sr-only" checked={v.id === variantId} onChange={() => { setVariantId(v.id); setQty(1); }} />
                    {v.name} · {money(v.price)}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {!p.has_variants && p.size_label && <p className="mt-6 text-sm text-mist">Size: <span className="font-semibold text-forest">{p.size_label}</span></p>}

          <div className="mt-6"><StockNote status={stockStatus} /></div>

          <div className="mt-5 flex flex-wrap gap-3">
            {purchasable && <QuantityStepper value={qty} max={Math.max(maxQty, 1)} onChange={setQty} />}
            <Button size="lg" className="min-w-[200px] flex-1" disabled={!purchasable} loading={adding} onClick={onAdd}>{purchasable ? `Add to bag · ${money(price * qty)}` : 'Out of stock'}</Button>
          </div>

          <ul className="mt-7 space-y-3 rounded-2xl bg-sage-wash p-5 text-sm text-forest">
            {standard && <li className="flex gap-3"><Icon name="truck" className="h-5 w-5 shrink-0 text-moss" /><span>{standard.label}: {standard.description}{standard.free_over_paise != null && <> · free over {money(standard.free_over_paise)}</>}</span></li>}
            {shipping?.delivery_note && <li className="flex gap-3"><Icon name="info" className="h-5 w-5 shrink-0 text-moss" /><span>{shipping.delivery_note}</span></li>}
            {store?.settings.returns.summary && <li className="flex gap-3"><Icon name="return" className="h-5 w-5 shrink-0 text-moss" /><span>{store.settings.returns.summary} <Link to="/pages/returns" className="underline">Returns policy</Link></span></li>}
          </ul>

          {(typeAttr.length > 0 || attr.benefit.length > 0 || attr.preference.length > 0) && (
            <dl className="mt-7 grid gap-4 sm:grid-cols-2">
              {typeAttr.length > 0 && <div><dt className="text-[11px] font-bold uppercase tracking-[0.18em] text-moss">Suited to</dt><dd className="mt-1 text-sm text-forest">{typeAttr.map((a) => a.label).join(', ')}</dd></div>}
              {attr.benefit.length > 0 && <div><dt className="text-[11px] font-bold uppercase tracking-[0.18em] text-moss">Benefits</dt><dd className="mt-1 text-sm text-forest">{attr.benefit.map((a) => a.label).join(', ')}</dd></div>}
              {attr.preference.length > 0 && <div className="sm:col-span-2"><dt className="sr-only">Preferences</dt><dd className="flex flex-wrap gap-2">{attr.preference.map((a) => <Badge key={a.value} tone="sage">{a.label}</Badge>)}</dd></div>}
            </dl>
          )}

          <div className="mt-8 border-t border-line">
            {p.description_html && <Section title="Description" defaultOpen><div className="prose-q" dangerouslySetInnerHTML={{ __html: p.description_html /* sanitised server-side */ }} /></Section>}
            {p.usage_instructions && <Section title="How to use"><p className="whitespace-pre-line">{p.usage_instructions}</p></Section>}
            {p.ingredients && <Section title="Ingredients"><p className="text-sm">{p.ingredients}</p><p className="mt-3 text-xs">Ingredient lists may change; always check the product packaging. Patch test before first use.</p></Section>}
            <Section title="Delivery & returns">
              <ul className="list-disc space-y-1 pl-5">{shipping?.methods.map((m) => <li key={m.code}>{m.label} ({m.description}): {m.free_over_paise != null ? `${money(m.fee_paise)}, free over ${money(m.free_over_paise)}` : money(m.fee_paise)}</li>)}</ul>
              <p className="mt-2">{store?.settings.returns.summary}</p>
            </Section>
          </div>
        </div>
      </Container>

      <Container>
        <Reviews slug={p.slug} avg={p.rating_avg} count={p.rating_count} />
        {p.related.length > 0 && (
          <section className="mt-20" aria-labelledby="related-h">
            <h2 id="related-h" className="mb-8 font-serif text-3xl font-light text-forest">Pairs well with</h2>
            <ProductGrid products={p.related} />
          </section>
        )}
      </Container>
    </>
  );
}
