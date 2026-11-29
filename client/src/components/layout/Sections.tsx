import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Banner } from '../../api/types';
import { useStore } from '../../context/StoreContext';
import { Icon } from '../ui/Icon';
import { cx } from '../../lib/format';

const isExternal = (h: string) => /^https?:\/\//.test(h);
function MaybeLink({ href, className, children, label }: { href: string; className?: string; children: React.ReactNode; label?: string }) {
  if (!href) return <div className={className}>{children}</div>;
  return isExternal(href) ? <a href={href} className={className} aria-label={label} rel="noopener noreferrer">{children}</a> : <Link to={href} className={className} aria-label={label}>{children}</Link>;
}

/** One banner: background artwork with optional text overlay managed from the admin. */
export function BannerSlide({ b, tall = true, priority }: { b: Banner; tall?: boolean; priority?: boolean }) {
  const dark = b.theme === 'dark';
  return (
    <MaybeLink href={b.href} label={b.title || b.cta_label || 'Banner'} className="relative block h-full overflow-hidden rounded-[22px]">
      <picture>
        {b.mobile_image_url && <source media="(max-width: 640px)" srcSet={b.mobile_image_url} />}
        {b.image_url ? <img src={b.image_url} alt="" loading={priority ? 'eager' : 'lazy'} className={cx('w-full object-cover', tall ? 'h-[420px] sm:h-[400px] lg:h-[460px]' : 'h-[260px] sm:h-[240px]')} />
          : <div className={cx('w-full bg-pink-wash', tall ? 'h-[420px] lg:h-[460px]' : 'h-[240px]')} />}
      </picture>
      {(b.title || b.subtitle || b.eyebrow) && (
        <div className={cx('absolute inset-0 flex flex-col justify-center p-6 sm:p-10 lg:p-14', tall ? 'max-w-[620px]' : 'max-w-[460px]', dark ? 'text-white' : 'text-forest')}>
          {b.eyebrow && <span className={cx('mb-3 w-fit rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] sm:text-[12px]', dark ? 'bg-pink text-white' : 'bg-black text-white')}>{b.eyebrow}</span>}
          {b.title && <p className={cx('font-bold leading-[1.05]', tall ? 'text-[34px] sm:text-[48px] lg:text-[60px]' : 'text-[26px] sm:text-[32px]')}>{b.title}</p>}
          {b.subtitle && <p className={cx('mt-3 max-w-md font-medium', tall ? 'text-[15px] sm:text-[17px]' : 'text-[14px]', dark ? 'text-white/85' : 'text-forest/80')}>{b.subtitle}</p>}
          {b.cta_label && <span className={cx('mt-6 inline-flex h-12 w-fit items-center gap-2 rounded-lg px-7 text-[14px] font-bold uppercase tracking-wide', dark ? 'bg-white text-black' : 'bg-black text-white')}>{b.cta_label}<Icon name="arrow-right" className="h-4 w-4" /></span>}
        </div>
      )}
    </MaybeLink>
  );
}

export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = banners.length;
  useEffect(() => {
    if (n < 2 || paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 5500);
    return () => clearInterval(t);
  }, [n, paused]);
  if (!n) return null;
  return (
    <section className="relative" aria-roledescription="carousel" aria-label="Offers" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="overflow-hidden rounded-[22px]">
        <div className="flex transition-transform duration-700 ease-out" style={{ transform: `translateX(-${i * 100}%)` }}>
          {banners.map((b, idx) => (
            <div key={b.id} className="w-full shrink-0" aria-hidden={idx !== i} role="group" aria-roledescription="slide" aria-label={`${idx + 1} of ${n}`}>
              <BannerSlide b={b} priority={idx === 0} />
            </div>
          ))}
        </div>
      </div>
      {n > 1 && (
        <>
          <button onClick={() => setI((i - 1 + n) % n)} className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-forest shadow-soft hover:bg-white" aria-label="Previous banner"><Icon name="chevron-left" /></button>
          <button onClick={() => setI((i + 1) % n)} className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-forest shadow-soft hover:bg-white" aria-label="Next banner"><Icon name="chevron-right" /></button>
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
            {banners.map((b, idx) => <button key={b.id} onClick={() => setI(idx)} className={cx('h-2.5 rounded-full transition-all', idx === i ? 'w-8 bg-pink' : 'w-2.5 bg-white/80')} aria-label={`Show banner ${idx + 1}`} aria-current={idx === i} />)}
          </div>
        </>
      )}
    </section>
  );
}

const TRUST_ICON: Record<string, string> = { truck: 'truck', cash: 'cash', return: 'return', lock: 'lock', chat: 'chat', leaf: 'leaf' };

/** Shipping / COD / contact / payment strip shown on the home and product pages. */
export function InfoStrip({ title }: { title?: string }) {
  const { store } = useStore();
  const items = store?.trust?.items || [];
  return (
    <section className="rounded-[22px] border border-line bg-white p-5 sm:p-7" aria-label={title || 'Shopping information'}>
      {title && <p className="mb-5 text-[13px] font-bold uppercase tracking-[0.16em] text-forest">{title}</p>}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.slice(0, 2).map((t) => (
          <div key={t.title} className="flex items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-pink-wash text-pink"><Icon name={TRUST_ICON[t.icon] || 'truck'} className="h-7 w-7" /></span>
            <div><p className="text-[16px] font-semibold text-forest">{t.title}</p><p className="text-sm text-mist">{t.body}</p></div>
          </div>
        ))}
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-pink-wash text-pink"><Icon name="chat" className="h-7 w-7" /></span>
          <div><p className="text-[16px] font-semibold text-forest">Have Queries or Concerns?</p><Link to="/contact-us" className="mt-1 inline-block rounded bg-black px-3 py-1 text-[12px] font-bold uppercase tracking-wide text-white hover:bg-pink">Contact us</Link></div>
        </div>
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-pink-wash text-pink"><Icon name="lock" className="h-7 w-7" /></span>
          <div><p className="text-[16px] font-semibold text-forest">Payment</p><p className="text-[13px] leading-snug text-mist">100% payment protection and an easy return policy, so you can shop worry-free.</p></div>
        </div>
      </div>
    </section>
  );
}

/** Numbered FAQ accordion (01, 02, …). */
export function FaqList({ items, title = 'FAQ’s', subtitle = 'We’ve gathered the most frequently asked questions from our customers.' }: { items: { q: string; a: string }[]; title?: string; subtitle?: string }) {
  const [open, setOpen] = useState<number | null>(0);
  if (!items.length) return null;
  return (
    <section className="grid gap-8 lg:grid-cols-[1fr_2fr]" aria-labelledby="faq-h">
      <div>
        <h2 id="faq-h" className="text-[30px] font-bold text-forest sm:text-[38px]">{title}</h2>
        <p className="mt-2 text-[15px] text-mist">{subtitle}</p>
        <Link to="/contact-us" className="mt-6 inline-flex h-11 items-center rounded-lg bg-black px-6 text-[13px] font-bold uppercase tracking-wide text-white hover:bg-pink">Still have questions?</Link>
      </div>
      <ul className="divide-y divide-line rounded-[22px] border border-line bg-white">
        {items.map((f, i) => (
          <li key={f.q}>
            <button className="flex w-full items-center gap-4 px-5 py-5 text-left sm:px-7" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
              <span className="text-[20px] font-bold text-pink">{String(i + 1).padStart(2, '0')}</span>
              <span className="flex-1 text-[16px] font-semibold text-forest">{f.q}</span>
              <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full text-xl transition', open === i ? 'rotate-45 bg-pink text-white' : 'bg-pink-wash text-pink')}>+</span>
            </button>
            {open === i && <p className="animate-fade-in px-5 pb-6 pl-[62px] text-[15px] leading-relaxed text-mist sm:px-7 sm:pl-[72px]">{f.a}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Small page header used by listing and info pages. */
export function PageTitle({ title, crumbs = [], children }: { title: string; crumbs?: { label: string; to?: string }[]; children?: React.ReactNode }) {
  return (
    <div className="pb-4 pt-8 sm:pt-10">
      <nav aria-label="Breadcrumb" className="mb-3 text-[15px] text-mist">
        <ol className="flex flex-wrap items-center gap-2">
          <li><Link to="/" className="inline-flex items-center gap-1.5 font-semibold text-forest hover:text-pink"><Icon name="home" className="h-4 w-4" filled />Home</Link></li>
          {crumbs.map((c) => <li key={c.label} className="flex items-center gap-2"><span aria-hidden>/</span>{c.to ? <Link to={c.to} className="hover:text-pink">{c.label}</Link> : <span aria-current="page">{c.label}</span>}</li>)}
        </ol>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold text-forest sm:text-[34px]">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export const Wrap = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cx('mx-auto w-full max-w-[1240px] px-4 sm:px-6', className)}>{children}</div>;
