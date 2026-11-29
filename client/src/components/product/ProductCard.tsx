import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Product } from '../../api/types';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { Skeleton, Spinner } from '../ui';
import { Icon } from '../ui/Icon';
import { cx, money } from '../../lib/format';

const BADGE_TONES: Record<string, string> = {
  TRENDING: 'bg-tan text-white', 'LIMITED STOCK': 'bg-royal text-white', 'NEW LAUNCH': 'bg-lime text-forest', 'SOLD OUT': 'bg-mist text-white',
  SALE: 'bg-pink text-white', OFFER: 'bg-pink text-white',
};

/** Badge text: the admin-set badge, otherwise derived from flags. */
export function productBadge(p: Product): { label: string; className: string } | null {
  const label = !p.in_stock ? 'SOLD OUT' : p.badge || (p.flags.new_arrival ? 'NEW' : p.flags.bestseller ? 'BEST SELLER' : p.discount_percent ? 'SALE' : null);
  if (!label) return null;
  return { label, className: BADGE_TONES[label.toUpperCase()] || 'bg-black text-white' };
}

export function RatingLine({ value, count, className }: { value: number | null; count: number; className?: string }) {
  if (!value || !count) return null;
  return (
    <p className={cx('flex items-center justify-center gap-1.5 text-[15px] text-forest/80', className)} aria-label={`Rated ${value.toFixed(1)} out of 5 from ${count} reviews`}>
      <span className="font-semibold text-[#F29A1F]">★ {value.toFixed(1)}</span>
      <span className="grid h-4 w-4 place-items-center rounded-full bg-black text-white"><Icon name="check" className="h-3 w-3" /></span>
      <span>| {count} Review{count === 1 ? '' : 's'}</span>
    </p>
  );
}

export function PriceLine({ price, compareAt, from, size = 'md', className }: { price: number; compareAt: number | null; from?: boolean; size?: 'md' | 'lg'; className?: string }) {
  const pct = compareAt && compareAt > price ? Math.round(((compareAt - price) / compareAt) * 100) : 0;
  return (
    <p className={cx('flex flex-wrap items-center justify-center gap-x-2 gap-y-1', className)}>
      <span className={cx('font-medium text-forest', size === 'lg' ? 'text-[26px]' : 'text-[21px]')}>{from && <span className="mr-1 text-sm text-mist">From</span>}{money(price)}</span>
      {pct > 0 && <>
        <span className="text-[15px] text-mist line-through"><span className="sr-only">MRP </span>{money(compareAt)}</span>
        <span className="rounded bg-okgreen-wash px-1.5 py-0.5 text-[14px] font-semibold text-okgreen">{pct}% off</span>
      </>}
    </p>
  );
}

export function WishlistButton({ product, className }: { product: Pick<Product, 'id' | 'name'>; className?: string }) {
  const { has, toggle } = useWishlist();
  const on = has(product.id);
  return (
    <button type="button" onClick={(e) => { e.preventDefault(); toggle(product.id, product.name); }} aria-pressed={on} aria-label={on ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
      className={cx('grid h-9 w-9 place-items-center rounded-full bg-white shadow-card transition hover:scale-105', on ? 'text-pink' : 'text-mist', className)}>
      <Icon name="heart" className="h-[18px] w-[18px]" filled={on} />
    </button>
  );
}

export function ProductCard({ product: p, footer, children }: { product: Product; footer?: ReactNode; compact?: boolean; children?: ReactNode }) {
  const { add } = useCart();
  const [busy, setBusy] = useState(false);
  const badge = productBadge(p);
  const quickAdd = async () => { setBusy(true); await add(p.id, 1, null); setBusy(false); };

  return (
    <article className="group flex h-full flex-col rounded-[22px] bg-white p-4 shadow-card ring-1 ring-black/[.03] transition hover:-translate-y-0.5 hover:shadow-soft">
      <div className="relative">
        {badge && <span className={cx('absolute left-0 top-0 z-10 rounded-md px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide', badge.className)}>{badge.label}</span>}
        <WishlistButton product={p} className="absolute right-0 top-0 z-10" />
        <Link to={`/products/${p.slug}`} className="block overflow-hidden rounded-xl" aria-label={p.name}>
          <div className="aspect-square">
            {p.image ? <img src={p.image.url} alt={p.image.alt} loading="lazy" className="h-full w-full object-contain transition duration-500 group-hover:scale-[1.04]" />
              : <div className="grid h-full place-items-center text-sm text-mist">No image</div>}
          </div>
        </Link>
      </div>
      <div className="flex flex-1 flex-col pt-4 text-center">
        <h3 className="line-clamp-2 text-[17px] font-medium leading-snug text-forest">
          <Link to={`/products/${p.slug}`} className="hover:text-pink">{p.name}{p.size_label && !p.has_variants ? ` – ${p.size_label}` : ''}</Link>
        </h3>
        {p.tagline && <p className="mt-1.5 line-clamp-2 text-[13px] font-semibold text-mist">{p.tagline}</p>}
        <RatingLine value={p.rating_avg} count={p.rating_count} className="mt-2" />
        <PriceLine price={p.price} compareAt={p.compare_at} from={p.price_from} className="mt-2" />
        {children && <div className="text-left">{children}</div>}
        <div className="mt-auto pt-4">
          {footer ?? (!p.in_stock
            ? <button disabled className="h-12 w-full rounded-xl bg-line text-[15px] font-bold uppercase tracking-wide text-mist">Sold out</button>
            : p.has_variants
              ? <Link to={`/products/${p.slug}`} className="flex h-12 w-full items-center justify-center rounded-xl bg-black text-[15px] font-bold uppercase tracking-wide text-white hover:bg-pink">Choose size</Link>
              : <button onClick={quickAdd} disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-black text-[15px] font-bold uppercase tracking-wide text-white transition hover:bg-pink disabled:opacity-70" aria-label={`Add ${p.name} to cart`}>
                  {busy && <Spinner className="h-4 w-4" />}Add to cart
                </button>)}
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden className="rounded-[22px] bg-white p-4 shadow-card">
      <Skeleton className="aspect-square rounded-xl" />
      <Skeleton className="mx-auto mt-4 h-5 w-3/4" />
      <Skeleton className="mx-auto mt-2 h-4 w-1/2" />
      <Skeleton className="mx-auto mt-3 h-6 w-2/3" />
      <Skeleton className="mt-4 h-12 w-full rounded-xl" />
    </div>
  );
}

export function ProductGrid({ products, loading, skeletons = 8, className }: { products?: Product[] | null; loading?: boolean; skeletons?: number; className?: string }) {
  const cls = cx('grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4', className);
  if (loading) return <div className={cls} aria-busy="true" aria-label="Loading products">{Array.from({ length: skeletons }, (_, i) => <ProductCardSkeleton key={i} />)}</div>;
  return <div className={cls}>{(products || []).map((p) => <ProductCard key={p.id} product={p} />)}</div>;
}

/** Pink rounded panel with products in a horizontal scroller (the storefront's main merchandising block). */
export function ProductRail({ products, loading }: { products?: Product[] | null; loading?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * (ref.current.clientWidth * 0.8), behavior: 'smooth' });
  const items = loading ? Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />) : (products || []).map((p) => <ProductCard key={p.id} product={p} />);
  return (
    <div className="bg-rail relative rounded-[28px] p-3 sm:p-6">
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth sm:gap-5">
        {items.map((el, i) => <div key={i} className="w-[46%] shrink-0 snap-start sm:w-[260px] lg:w-[268px]">{el}</div>)}
      </div>
      {!loading && (products?.length || 0) > 4 && (
        <>
          <button onClick={() => scroll(-1)} className="absolute -left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-forest shadow-soft hover:bg-pink hover:text-white md:grid" aria-label="Scroll left"><Icon name="chevron-left" /></button>
          <button onClick={() => scroll(1)} className="absolute -right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-forest shadow-soft hover:bg-pink hover:text-white md:grid" aria-label="Scroll right"><Icon name="chevron-right" /></button>
        </>
      )}
    </div>
  );
}

/** Section heading: large title + description on the left, pink VIEW ALL button on the right. */
export function SectionHead({ title, subtitle, href, as: H = 'h2' }: { title: string; subtitle?: string; href?: string; as?: 'h1' | 'h2' }) {
  return (
    <div className="mb-5 sm:mb-6">
      <div className="flex items-center justify-between gap-4">
        <H className="text-[24px] font-bold leading-tight text-forest sm:text-[32px]">{title}</H>
        {href && <Link to={href} className="shrink-0 rounded bg-pink px-4 py-2 text-[12px] font-bold uppercase tracking-wide text-white shadow-pink hover:bg-pink-dark sm:px-5 sm:text-[13px]">View all</Link>}
      </div>
      {subtitle && <p className="mt-2 max-w-4xl text-[14px] leading-relaxed text-forest/80 sm:text-[15px]">{subtitle}</p>}
    </div>
  );
}
