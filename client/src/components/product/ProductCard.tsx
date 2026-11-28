import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Product } from '../../api/types';
import { useCart } from '../../context/CartContext';
import { Badge, Button, Price, Skeleton, Stars } from '../ui';
import { cx } from '../../lib/format';

export function productBadge(p: Product): { label: string; tone: 'clay' | 'sage' | 'forest' | 'neutral' } | null {
  if (!p.in_stock) return { label: 'Sold out', tone: 'neutral' };
  if (p.discount_percent) return { label: `${p.discount_percent}% off`, tone: 'clay' };
  if (p.flags.new_arrival) return { label: 'New', tone: 'sage' };
  if (p.flags.bestseller) return { label: 'Bestseller', tone: 'forest' };
  return null;
}

export function ProductCard({ product: p, children, footer, compact }: { product: Product; children?: ReactNode; footer?: ReactNode; compact?: boolean }) {
  const { add } = useCart();
  const [busy, setBusy] = useState(false);
  const badge = productBadge(p);
  const second = p.images[1];

  const quickAdd = async () => {
    setBusy(true);
    await add(p.id, 1, null);
    setBusy(false);
  };

  return (
    <article className="group flex flex-col">
      <Link to={`/products/${p.slug}`} className="relative block overflow-hidden rounded-2xl bg-ivory-deep" aria-label={p.name}>
        <div className="aspect-[6/7]">
          {p.image ? (
            <>
              <img src={p.image.url} alt={p.image.alt} loading="lazy" className={cx('h-full w-full object-cover transition duration-500', second && 'group-hover:opacity-0')} />
              {second && <img src={second.url} alt="" loading="lazy" aria-hidden className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition duration-500 group-hover:scale-100 group-hover:opacity-100" />}
            </>
          ) : <div className="grid h-full place-items-center text-sm text-mist">No image</div>}
        </div>
        {badge && <Badge tone={badge.tone} className="absolute left-3 top-3">{badge.label}</Badge>}
      </Link>
      <div className="flex flex-1 flex-col pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-moss">{p.category.name}</p>
        <h3 className={cx('mt-1 font-serif leading-snug text-forest', compact ? 'text-base' : 'text-[17px]')}>
          <Link to={`/products/${p.slug}`} className="hover:underline hover:underline-offset-4">{p.name}</Link>
        </h3>
        {!compact && <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-mist">{p.short_description}</p>}
        {p.rating_count > 0 && <div className="mt-2"><Stars value={p.rating_avg} count={p.rating_count} size="h-3.5 w-3.5" /></div>}
        {children}
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          {/* The badge already shows the discount, so the price line omits it. */}
          <Price price={p.price} compareAt={p.compare_at} from={p.price_from} showPercent={!badge || badge.tone !== 'clay'} />
          {p.size_label && !p.has_variants && <span className="text-xs text-mist">{p.size_label}</span>}
        </div>
        {footer ?? (
          <div className="pt-3">
            {!p.in_stock ? <Button variant="secondary" size="sm" block disabled>Sold out</Button>
              : p.has_variants ? <Link to={`/products/${p.slug}`} className="inline-flex h-9 w-full items-center justify-center rounded-full border border-forest/25 text-[13px] font-semibold text-forest hover:border-forest hover:bg-forest/5">Choose size</Link>
              : <Button variant="secondary" size="sm" block loading={busy} onClick={quickAdd} aria-label={`Add ${p.name} to bag`}>Add to bag</Button>}
          </div>
        )}
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden>
      <Skeleton className="aspect-[6/7] rounded-2xl" />
      <Skeleton className="mt-4 h-3 w-1/3" />
      <Skeleton className="mt-2 h-5 w-3/4" />
      <Skeleton className="mt-2 h-4 w-full" />
      <Skeleton className="mt-4 h-9 w-full rounded-full" />
    </div>
  );
}

export function ProductGrid({ products, loading, skeletons = 8, className }: { products?: Product[] | null; loading?: boolean; skeletons?: number; className?: string }) {
  const cls = cx('grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4', className);
  if (loading) return <div className={cls} aria-busy="true" aria-label="Loading products">{Array.from({ length: skeletons }, (_, i) => <ProductCardSkeleton key={i} />)}</div>;
  return <div className={cls}>{(products || []).map((p) => <ProductCard key={p.id} product={p} />)}</div>;
}
