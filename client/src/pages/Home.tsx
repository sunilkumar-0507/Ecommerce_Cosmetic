import { Link } from 'react-router-dom';
import { storeApi } from '../api/store';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useStore } from '../context/StoreContext';
import { ErrorState, Skeleton } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ProductRail, SectionHead } from '../components/product/ProductCard';
import { BannerCarousel, BannerSlide, FaqList, InfoStrip, Wrap } from '../components/layout/Sections';
import { date } from '../lib/format';
import type { HomeData } from '../api/types';

function BrandStory({ s }: { s: NonNullable<HomeData['brand_story']> }) {
  return (
    <section className="grid items-center gap-8 overflow-hidden rounded-[28px] bg-pink-wash lg:grid-cols-2" aria-labelledby="story-h">
      {s.image_url && <img src={s.image_url} alt={s.image_alt} loading="lazy" className="h-full max-h-[520px] w-full object-cover" />}
      <div className="p-6 sm:p-10 lg:pr-14">
        {s.eyebrow && <p className="mb-2 text-[13px] font-bold uppercase tracking-[0.16em] text-pink">{s.eyebrow}</p>}
        <h2 id="story-h" className="text-[30px] font-bold leading-tight text-forest sm:text-[40px]">{s.title}</h2>
        <p className="mt-5 text-[15px] leading-[1.8] text-forest/80">{s.body}</p>
        {s.cta_label && s.cta_href && <Link to={s.cta_href} className="mt-7 inline-flex h-12 items-center rounded-lg bg-black px-8 text-[14px] font-bold uppercase tracking-wide text-white hover:bg-pink">{s.cta_label}</Link>}
      </div>
    </section>
  );
}

function Pledges({ p }: { p: NonNullable<HomeData['pledges']> }) {
  return (
    <section aria-labelledby="pledges-h">
      <div className="text-center">
        {p.eyebrow && <p className="text-[13px] font-bold uppercase tracking-[0.18em] text-pink">{p.eyebrow}</p>}
        <h2 id="pledges-h" className="mt-2 text-[28px] font-bold text-forest sm:text-[36px]">{p.title}</h2>
      </div>
      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {p.items.map((it) => (
          <div key={it.title} className="rounded-[22px] border border-line bg-white p-7 text-center shadow-card">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-black text-white"><Icon name={it.icon} className="h-8 w-8" /></span>
            <h3 className="mt-5 text-[19px] font-semibold text-forest">{it.title}</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-mist">{it.body}</p>
          </div>
        ))}
      </div>
      {p.badges.length > 0 && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {p.badges.map((b) => (
            <div key={b.title} className="flex items-center justify-center gap-4 rounded-[22px] bg-black px-6 py-5 text-white">
              <Icon name="leaf" className="h-8 w-8 text-pink-light" />
              <div><p className="text-[18px] font-semibold">{b.title}</p><p className="text-sm text-white/70">{b.body}</p></div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Testimonials({ t }: { t: HomeData['testimonials'] }) {
  if (!t.items.length) return null;
  return (
    <section aria-labelledby="reviews-h">
      <SectionHead title={t.title || 'What our customers say'} subtitle={t.subtitle} />
      <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2">
        {t.items.map((r) => (
          <figure key={r.id} className="w-[300px] shrink-0 snap-start rounded-[22px] border border-line bg-white p-6 shadow-card">
            <p className="text-[#F29A1F]" aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}<span className="text-line">{'★'.repeat(5 - r.rating)}</span></p>
            <p className="mt-2 font-semibold text-forest">{r.title}</p>
            <blockquote className="mt-2 line-clamp-4 text-[14px] leading-relaxed text-mist">{r.body}</blockquote>
            <figcaption className="mt-4 text-[13px] text-forest">
              <span className="font-semibold">{r.author}</span>{r.is_verified_purchase && <span className="ml-1 text-okgreen">· Verified buyer</span>}
              {r.product_slug && <Link to={`/products/${r.product_slug}`} className="mt-1 block truncate text-pink hover:underline">{r.product_name}</Link>}
              <span className="block text-mist">{date(r.created_at)}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const { store } = useStore();
  const { data, loading, error, reload } = useAsync(() => storeApi.home(), []);
  const s = store?.settings.store;
  useSeo({ title: s ? `${s.name} — ${s.tagline || 'Skin, hair & body care'}` : 'Skin, hair & body care', description: 'Shop gentle, dermatologist-reviewed skin care, hair care, body care and combos. Free shipping above ₹999 and cash on delivery.' });

  if (error) return <Wrap className="py-16"><ErrorState error={error} onRetry={reload} /></Wrap>;

  const cols = data?.collections || [];
  return (
    <div className="space-y-12 pb-8 pt-5 sm:space-y-16 sm:pt-6">
      <Wrap>
        {loading ? <Skeleton className="h-[420px] rounded-[22px] lg:h-[460px]" /> : data && data.banners.hero.length > 0 && <BannerCarousel banners={data.banners.hero} />}
      </Wrap>

      {loading && <Wrap><Skeleton className="mb-5 h-9 w-56" /><ProductRail loading /></Wrap>}

      {cols.map((c, i) => (
        <div key={c.title} className="space-y-12 sm:space-y-16">
          <Wrap><section aria-label={c.title}><SectionHead title={c.title} subtitle={c.subtitle} href={c.href} /><ProductRail products={c.products} /></section></Wrap>
          {i === 1 && data && data.banners.mid.length > 0 && (
            <Wrap><div className="grid gap-5 md:grid-cols-2">{data.banners.mid.map((b) => <BannerSlide key={b.id} b={b} tall={false} />)}</div></Wrap>
          )}
        </div>
      ))}

      {data?.brand_story && <Wrap><BrandStory s={data.brand_story} /></Wrap>}
      {data?.pledges && <Wrap><Pledges p={data.pledges} /></Wrap>}
      {data && <Wrap><Testimonials t={data.testimonials} /></Wrap>}
      {data && <Wrap><InfoStrip /></Wrap>}
      {data?.faqs && <Wrap><FaqList items={data.faqs.items} title={data.faqs.title || 'FAQ’s'} /></Wrap>}
    </div>
  );
}
