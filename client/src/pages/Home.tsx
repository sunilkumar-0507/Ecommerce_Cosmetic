import { Link } from 'react-router-dom';
import { storeApi } from '../api/store';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useStore } from '../context/StoreContext';
import { ButtonLink, Container, ErrorState, Eyebrow, Skeleton, Stars } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ProductGrid } from '../components/product/ProductCard';
import { NewsletterForm } from '../components/layout/Footer';
import { cx, date } from '../lib/format';
import type { HomeData } from '../api/types';

const TONES = { sage: 'bg-sage-soft', clay: 'bg-clay-soft', ivory: 'bg-ivory-deep', forest: 'bg-forest text-ivory' } as const;

function SectionHead({ eyebrow, title, subtitle, href, linkLabel = 'View all' }: { eyebrow?: string; title?: string; subtitle?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-xl">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        {title && <h2 className="font-serif text-[28px] font-light leading-tight text-forest sm:text-4xl">{title}</h2>}
        {subtitle && <p className="mt-2 text-[15px] text-mist">{subtitle}</p>}
      </div>
      {href && <Link to={href} className="group inline-flex items-center gap-1.5 text-sm font-semibold text-forest">{linkLabel}<Icon name="arrow-right" className="h-4 w-4 transition group-hover:translate-x-0.5" /></Link>}
    </div>
  );
}

function Hero({ hero }: { hero: NonNullable<HomeData['hero']> }) {
  return (
    <section className="relative overflow-hidden bg-sage-wash">
      <Container className="grid items-center gap-10 py-12 sm:py-16 lg:min-h-[620px] lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-20">
        <div className="max-w-xl animate-rise">
          {hero.eyebrow && <Eyebrow>{hero.eyebrow}</Eyebrow>}
          <h1 className="font-serif text-[40px] font-light leading-[1.05] tracking-tight text-forest sm:text-6xl lg:text-[68px]">{hero.title}</h1>
          {hero.subtitle && <p className="mt-6 max-w-lg text-base leading-relaxed text-mist sm:text-lg">{hero.subtitle}</p>}
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink to={hero.cta_href || '/shop'} size="lg">{hero.cta_label}</ButtonLink>
            {hero.secondary_cta_label && <ButtonLink to={hero.secondary_cta_href || '/build-your-routine'} size="lg" variant="secondary">{hero.secondary_cta_label}</ButtonLink>}
          </div>
        </div>
        {hero.image_url && (
          <div className="relative">
            <img src={hero.image_url} alt={hero.image_alt} className="aspect-[4/3] w-full rounded-[28px] object-cover shadow-soft lg:aspect-[16/12]" fetchPriority="high" />
          </div>
        )}
      </Container>
    </section>
  );
}

function Trust({ items }: { items: NonNullable<HomeData['trust']>['items'] }) {
  return (
    <section className="border-y border-line bg-ivory">
      <Container className="grid grid-cols-2 gap-6 py-7 lg:grid-cols-4">
        {items.map((t) => (
          <div key={t.title} className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sage-wash text-moss"><Icon name={t.icon} className="h-[18px] w-[18px]" /></span>
            <div><p className="text-sm font-semibold text-forest">{t.title}</p><p className="text-[13px] text-mist">{t.body}</p></div>
          </div>
        ))}
      </Container>
    </section>
  );
}

function RoutinePromo({ promo }: { promo: NonNullable<HomeData['routine_promo']> }) {
  const steps = ['Choose skin, hair or body', 'Tell us your type & goals', 'Set a budget & routine size', 'Get a routine you can adjust'];
  return (
    <section className="my-20 sm:my-24" aria-labelledby="routine-promo">
      <Container>
        <div className="grid overflow-hidden rounded-[32px] bg-forest text-ivory lg:grid-cols-2">
          <div className="p-8 sm:p-12 lg:p-16">
            <Eyebrow className="text-sage">{promo.eyebrow}</Eyebrow>
            <h2 id="routine-promo" className="font-serif text-[32px] font-light leading-tight sm:text-5xl">{promo.title}</h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ivory/75">{promo.body}</p>
            <ol className="mt-8 grid gap-3 sm:grid-cols-2">
              {steps.map((s, i) => (
                <li key={s} className="flex items-center gap-3 rounded-2xl bg-ivory/[0.06] px-4 py-3 text-sm ring-1 ring-ivory/10">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sage text-xs font-bold text-forest">{i + 1}</span>{s}
                </li>
              ))}
            </ol>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/build-your-routine" className="inline-flex h-12 items-center gap-2 rounded-full bg-ivory px-8 text-[15px] font-semibold text-forest hover:bg-white">{promo.cta_label}<Icon name="arrow-right" className="h-4 w-4" /></Link>
            </div>
            <p className="mt-6 text-xs text-ivory/50">Shopping guidance based on product information — not medical advice.</p>
          </div>
          {promo.image_url && <img src={promo.image_url} alt={promo.image_alt} className="h-full min-h-[280px] w-full object-cover" loading="lazy" />}
        </div>
      </Container>
    </section>
  );
}

function FinderPromo({ promo }: { promo: NonNullable<HomeData['finder_promo']> }) {
  const options = [
    { care: 'skincare', label: 'Skincare', icon: 'drop' },
    { care: 'haircare', label: 'Haircare', icon: 'leaf' },
    { care: 'bodycare', label: 'Bodycare', icon: 'sparkle' },
  ];
  return (
    <section className="my-20 sm:my-24" aria-labelledby="finder-promo">
      <Container>
        <div className="grid items-center gap-10 rounded-[32px] border border-line bg-ivory-card p-8 sm:p-12 lg:grid-cols-[1fr_1.1fr] lg:p-16">
          <div>
            <Eyebrow>{promo.eyebrow}</Eyebrow>
            <h2 id="finder-promo" className="font-serif text-[32px] font-light leading-tight text-forest sm:text-[44px]">{promo.title}</h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-mist">{promo.body}</p>
            <ButtonLink to="/find-your-products" size="lg" className="mt-8">{promo.cta_label}</ButtonLink>
          </div>
          <div>
            <p className="mb-4 text-sm font-semibold text-forest">Start with a category</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {options.map((o) => (
                <Link key={o.care} to={`/find-your-products?category=${o.care}`} className="group flex items-center gap-3 rounded-2xl border border-line bg-white/70 p-5 transition hover:border-forest hover:shadow-soft sm:flex-col sm:items-start sm:gap-5">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-sage-wash text-moss transition group-hover:bg-forest group-hover:text-ivory"><Icon name={o.icon} /></span>
                  <span className="font-serif text-lg text-forest">{o.label}</span>
                  <Icon name="arrow-right" className="ml-auto h-4 w-4 text-mist sm:hidden" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div>
      <Skeleton className="h-[520px] rounded-none" />
      <Container className="py-16"><Skeleton className="mb-8 h-10 w-64" /><ProductGrid loading skeletons={4} /></Container>
    </div>
  );
}

export default function Home() {
  const { store } = useStore();
  const { data, loading, error, reload } = useAsync(() => storeApi.home(), []);
  const faqLd = data?.faqs?.items.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: data.faqs.items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) } : null;
  useSeo(store ? { title: `${store.settings.store.name} — ${store.settings.store.tagline}`, description: data?.hero?.subtitle, image: data?.hero?.image_url, jsonLd: faqLd } : null);

  if (loading) return <HomeSkeleton />;
  if (error || !data) return <Container className="py-20"><ErrorState error={error} onRetry={reload} /></Container>;

  const [firstCollection, ...restCollections] = data.collections;

  return (
    <>
      {data.hero && <Hero hero={data.hero} />}
      {data.trust && data.trust.items.length > 0 && <Trust items={data.trust.items} />}

      {data.featured_categories.items.length > 0 && (
        <section className="mt-20 sm:mt-24">
          <Container>
            <SectionHead title={data.featured_categories.title} subtitle={data.featured_categories.subtitle} href="/shop" linkLabel="Shop all" />
            <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
              {data.featured_categories.items.map((c) => (
                <Link key={c.id} to={`/collections/${c.slug}`} className="group relative overflow-hidden rounded-3xl bg-ivory-deep">
                  {c.image_url && <img src={c.image_url} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.03]" />}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest-ink/70 to-transparent p-5 pt-16 text-ivory">
                    <p className="font-serif text-xl sm:text-2xl">{c.name}</p>
                    {c.description && <p className="mt-1 hidden text-[13px] text-ivory/80 sm:line-clamp-2">{c.description}</p>}
                  </div>
                </Link>
              ))}
            </div>
          </Container>
        </section>
      )}

      {firstCollection && (
        <section className="mt-20 sm:mt-24"><Container><SectionHead title={firstCollection.title} subtitle={firstCollection.subtitle} href={firstCollection.href} /><ProductGrid products={firstCollection.products} /></Container></section>
      )}

      {data.routine_promo && <RoutinePromo promo={data.routine_promo} />}

      {restCollections.slice(0, 1).map((c) => (
        <section key={c.title} className="mt-20 sm:mt-24"><Container><SectionHead title={c.title} subtitle={c.subtitle} href={c.href} /><ProductGrid products={c.products} /></Container></section>
      ))}

      {data.promo_banners.length > 0 && (
        <section className="mt-20 sm:mt-24">
          <Container className={cx('grid gap-6', data.promo_banners.length > 1 && 'lg:grid-cols-2')}>
            {data.promo_banners.map((b) => (
              <div key={b.title} className={cx('grid overflow-hidden rounded-[28px] sm:grid-cols-2', TONES[b.tone])}>
                <div className="flex flex-col justify-center p-8 sm:p-10">
                  {b.eyebrow && <Eyebrow className={b.tone === 'forest' ? 'text-sage' : ''}>{b.eyebrow}</Eyebrow>}
                  <h3 className="font-serif text-2xl leading-tight sm:text-[28px]">{b.title}</h3>
                  {b.body && <p className={cx('mt-3 text-sm', b.tone === 'forest' ? 'text-ivory/75' : 'text-mist')}>{b.body}</p>}
                  {b.cta_label && b.cta_href && <ButtonLink to={b.cta_href} size="sm" variant={b.tone === 'forest' ? 'secondary' : 'primary'} className="mt-6 self-start">{b.cta_label}</ButtonLink>}
                </div>
                {b.image_url && <img src={b.image_url} alt={b.image_alt} loading="lazy" className="h-56 w-full object-cover sm:h-full" />}
              </div>
            ))}
          </Container>
        </section>
      )}

      {data.finder_promo && <FinderPromo promo={data.finder_promo} />}

      {restCollections.slice(1).map((c) => (
        <section key={c.title} className="mt-20 sm:mt-24"><Container><SectionHead title={c.title} subtitle={c.subtitle} href={c.href} /><ProductGrid products={c.products} /></Container></section>
      ))}

      {data.benefits && data.benefits.items.length > 0 && (
        <section className="mt-20 sm:mt-24">
          <Container>
            <SectionHead title={data.benefits.title} />
            <div className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {data.benefits.items.map((b) => (
                <div key={b.title} className="bg-ivory p-7">
                  <Icon name={b.icon} className="h-6 w-6 text-moss" />
                  <p className="mt-5 font-serif text-lg text-forest">{b.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-mist">{b.body}</p>
                </div>
              ))}
            </div>
          </Container>
        </section>
      )}

      {data.brand_story && (
        <section className="mt-20 sm:mt-24">
          <Container className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            {data.brand_story.image_url && <img src={data.brand_story.image_url} alt={data.brand_story.image_alt} loading="lazy" className="aspect-[5/4] w-full rounded-[28px] object-cover" />}
            <div>
              {data.brand_story.eyebrow && <Eyebrow>{data.brand_story.eyebrow}</Eyebrow>}
              <h2 className="font-serif text-[32px] font-light leading-tight text-forest sm:text-[44px]">{data.brand_story.title}</h2>
              <p className="mt-6 whitespace-pre-line text-base leading-relaxed text-mist">{data.brand_story.body}</p>
              {data.brand_story.cta_label && data.brand_story.cta_href && <ButtonLink to={data.brand_story.cta_href} variant="link" className="mt-6">{data.brand_story.cta_label}</ButtonLink>}
            </div>
          </Container>
        </section>
      )}

      {data.testimonials.items.length > 0 && (
        <section className="mt-20 sm:mt-24">
          <Container>
            <SectionHead title={data.testimonials.title} subtitle={data.testimonials.subtitle} />
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.testimonials.items.map((r) => (
                <figure key={r.id} className="flex flex-col rounded-3xl border border-line bg-ivory-card p-7">
                  <Stars value={r.rating} showCount={false} />
                  <blockquote className="mt-4 flex-1"><p className="font-serif text-lg text-forest">“{r.title}”</p><p className="mt-2 line-clamp-5 text-sm leading-relaxed text-mist">{r.body}</p></blockquote>
                  <figcaption className="mt-6 border-t border-line pt-4 text-[13px]">
                    <span className="font-semibold text-forest">{r.author}</span>
                    {r.is_verified_purchase && <span className="ml-2 inline-flex items-center gap-1 text-moss"><Icon name="check" className="h-3.5 w-3.5" />Verified purchase</span>}
                    <span className="block text-mist">on <Link to={`/products/${r.product_slug}`} className="underline underline-offset-2">{r.product_name}</Link> · {date(r.created_at)}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </Container>
        </section>
      )}

      {data.faqs && data.faqs.items.length > 0 && (
        <section className="mt-20 sm:mt-24">
          <Container className="grid gap-10 lg:grid-cols-[1fr_1.6fr]">
            <SectionHead title={data.faqs.title} subtitle="Can’t find what you need? Get in touch with our care team." />
            <div className="divide-y divide-line border-y border-line">
              {data.faqs.items.map((f) => (
                <details key={f.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-left font-serif text-lg text-forest">
                    {f.q}<Icon name="plus" className="h-5 w-5 shrink-0 transition group-open:rotate-45" />
                  </summary>
                  <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-mist">{f.a}</p>
                </details>
              ))}
            </div>
          </Container>
        </section>
      )}

      {store?.newsletter && (
        <section className="mt-20 sm:mt-24">
          <Container>
            <div className="flex flex-col items-center rounded-[32px] bg-sage-soft px-6 py-14 text-center">
              <h2 className="font-serif text-3xl font-light text-forest">{store.newsletter.title}</h2>
              <p className="mt-2 max-w-md text-sm text-mist">{store.newsletter.body}</p>
              <div className="mt-6 w-full max-w-md"><NewsletterForm source="home" tone="light" /></div>
            </div>
          </Container>
        </section>
      )}
    </>
  );
}
