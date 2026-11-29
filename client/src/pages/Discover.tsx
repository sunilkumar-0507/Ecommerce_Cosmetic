import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { storeApi } from '../api/store';
import { ApiError } from '../api/client';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useStore } from '../context/StoreContext';
import { useWishlist } from '../context/WishlistContext';
import { Button, EmptyState, ErrorState, Input, Pagination, Skeleton, Textarea } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { ProductGrid } from '../components/product/ProductCard';
import { PageTitle, Wrap } from '../components/layout/Sections';
import { date } from '../lib/format';

// ---------- Ingredients ----------
export function IngredientsPage() {
  const { store } = useStore();
  const { data, loading, error, reload } = useAsync(() => storeApi.ingredients(), []);
  useSeo({ title: `Ingredients — ${store?.settings.store.name || 'Qirevane'}`, description: 'The key ingredients behind our skin, hair and body care, and what each one does.' });
  return (
    <Wrap className="pb-10">
      <PageTitle title="Our Key Ingredients" crumbs={[{ label: 'Ingredients' }]} />
      <p className="-mt-1 mb-8 max-w-3xl text-[15px] text-mist">Every formula is built around a few hard-working ingredients. Tap one to see the products that contain it.</p>
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {loading ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-56 rounded-[22px]" />) : data?.items.map((i) => (
            <Link key={i.slug} to={`/ingredients/${i.slug}`} className="group flex flex-col rounded-[22px] border border-line bg-white p-6 shadow-card transition hover:-translate-y-0.5 hover:border-pink">
              <div className="flex items-center gap-4">
                {i.image_url && <img src={i.image_url} alt="" className="h-20 w-20 rounded-full object-cover" />}
                <div><h2 className="text-[20px] font-semibold text-forest group-hover:text-pink">{i.name}</h2><p className="text-[13px] text-mist">{i.product_count} product{i.product_count === 1 ? '' : 's'}</p></div>
              </div>
              <p className="mt-4 line-clamp-3 text-[14px] leading-relaxed text-mist">{i.description}</p>
              <span className="mt-auto pt-4 text-[13px] font-bold uppercase tracking-wide text-pink">Shop products →</span>
            </Link>
          ))}
        </div>
      )}
    </Wrap>
  );
}

// ---------- Blog ----------
export function BlogList() {
  const { store } = useStore();
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(() => storeApi.blog(page), [page]);
  useSeo({ title: `Blog — ${store?.settings.store.name || 'Qirevane'}`, description: 'Skin care routines, hair care tips and ingredient guides.' });
  return (
    <Wrap className="pb-10">
      <PageTitle title="Blog" crumbs={[{ label: 'Blog' }]} />
      {error ? <ErrorState error={error} onRetry={reload} /> : !loading && data?.items.length === 0 ? <EmptyState icon="file" title="No posts yet" body="Check back soon for tips and guides." /> : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {loading ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-80 rounded-[22px]" />) : data?.items.map((p) => (
            <article key={p.slug} className="group overflow-hidden rounded-[22px] border border-line bg-white shadow-card">
              <Link to={`/blog/${p.slug}`} className="block">
                {p.cover_image_url && <img src={p.cover_image_url} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover transition duration-500 group-hover:scale-[1.03]" />}
                <div className="p-5">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-pink">{date(p.published_at)}</p>
                  <h2 className="mt-2 line-clamp-2 text-[18px] font-semibold leading-snug text-forest group-hover:text-pink">{p.title}</h2>
                  <p className="mt-2 line-clamp-3 text-[14px] text-mist">{p.excerpt}</p>
                  <span className="mt-4 inline-block text-[13px] font-bold uppercase tracking-wide text-forest">Read more →</span>
                </div>
              </Link>
            </article>
          ))}
        </div>
      )}
      {data && <div className="mt-10"><Pagination page={data.page} pages={data.pages} onPage={setPage} /></div>}
    </Wrap>
  );
}

export function BlogPostPage() {
  const { slug = '' } = useParams();
  const { store } = useStore();
  const { data, loading, error } = useAsync(() => storeApi.blogPost(slug), [slug]);
  useSeo(data ? { title: `${data.title} — ${store?.settings.store.name || 'Qirevane'}`, description: data.excerpt, image: data.cover_image_url } : null);
  if (loading) return <Wrap className="max-w-3xl py-12"><Skeleton className="h-10 w-3/4" /><Skeleton className="mt-6 aspect-[16/9] rounded-[22px]" /><Skeleton className="mt-6 h-64" /></Wrap>;
  if (error || !data) return <Wrap className="py-20"><EmptyState icon="file" title="Post not found" action={<Link to="/blog" className="font-semibold text-pink underline">Back to the blog</Link>} /></Wrap>;
  return (
    <Wrap className="pb-10">
      <div className="mx-auto max-w-3xl">
        <PageTitle title={data.title} crumbs={[{ label: 'Blog', to: '/blog' }, { label: data.title }]} />
        <p className="mb-6 text-sm text-mist">{data.author_name && <>By <span className="font-semibold text-forest">{data.author_name}</span> · </>}{date(data.published_at)}</p>
        {data.cover_image_url && <img src={data.cover_image_url} alt="" className="mb-8 aspect-[16/9] w-full rounded-[22px] object-cover" />}
        {/* sanitised server-side */}
        <div className="prose-q text-[16px]" dangerouslySetInnerHTML={{ __html: data.body_html }} />
      </div>
      {data.more.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-5 text-[24px] font-bold text-forest">More from the blog</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {data.more.map((p) => (
              <Link key={p.slug} to={`/blog/${p.slug}`} className="group overflow-hidden rounded-[22px] border border-line bg-white shadow-card">
                {p.cover_image_url && <img src={p.cover_image_url} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />}
                <p className="p-4 text-[16px] font-semibold text-forest group-hover:text-pink">{p.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </Wrap>
  );
}

// ---------- Wishlist ----------
export function WishlistPage() {
  const { ids, clear } = useWishlist();
  const { data, loading } = useAsync(() => (ids.length ? storeApi.productsByIds(ids) : Promise.resolve({ items: [] })), [ids.join(',')]);
  useSeo({ title: 'My Wishlist', noindex: true });
  const items = (data?.items || []).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  return (
    <Wrap className="pb-10">
      <PageTitle title="My Wishlist" crumbs={[{ label: 'Wishlist' }]}>
        {ids.length > 0 && <button onClick={clear} className="text-sm font-semibold text-mist underline hover:text-pink">Clear wishlist</button>}
      </PageTitle>
      {ids.length === 0 ? (
        <EmptyState icon="heart" title="Your wishlist is empty" body="Tap the heart on any product to save it here." action={<Link to="/all-products" className="inline-flex h-11 items-center rounded-lg bg-black px-6 text-sm font-bold uppercase text-white hover:bg-pink">Shop now</Link>} />
      ) : <div className="bg-rail rounded-[28px] p-3 sm:p-6"><ProductGrid products={items} loading={loading} skeletons={Math.min(ids.length, 8)} /></div>}
    </Wrap>
  );
}

// ---------- Contact & distributor ----------
function EnquiryForm({ type }: { type: 'contact' | 'distributor' }) {
  const [f, setF] = useState({ name: '', email: '', phone: '', city: '', subject: '', message: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'done'; message?: string; error?: string }>({ status: 'idle' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (f.name.trim().length < 2) err.name = 'Enter your name';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) err.email = 'Enter a valid email address';
    if (f.message.trim().length < 5) err.message = 'Tell us a little more';
    if (type === 'distributor' && f.city.trim().length < 2) err.city = 'Enter your city';
    setErrors(err);
    if (Object.keys(err).length) return;
    setState({ status: 'loading' });
    try {
      const r = await storeApi.enquiry({ type, ...f });
      setState({ status: 'done', message: r.message });
    } catch (ex) {
      if (ex instanceof ApiError) setErrors(ex.fields);
      setState({ status: 'idle', error: (ex as Error).message });
    }
  };
  if (state.status === 'done') {
    return <div className="rounded-[22px] bg-okgreen-wash p-8 text-center" role="status"><Icon name="check" className="mx-auto h-10 w-10 text-okgreen" /><p className="mt-3 text-[18px] font-semibold text-forest">{state.message}</p></div>;
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-[22px] border border-line bg-white p-6 shadow-card sm:grid-cols-2 sm:p-8">
      <Input label={type === 'distributor' ? 'Full name / Business name' : 'Your name'} value={f.name} onChange={set('name')} error={errors.name} autoComplete="name" />
      <Input label="Email" type="email" value={f.email} onChange={set('email')} error={errors.email} autoComplete="email" />
      <Input label="Phone" value={f.phone} onChange={set('phone')} error={errors.phone} optional={type === 'contact'} autoComplete="tel" inputMode="tel" />
      {type === 'distributor' ? <Input label="City / Region" value={f.city} onChange={set('city')} error={errors.city} /> : <Input label="Subject" value={f.subject} onChange={set('subject')} optional />}
      <Textarea className="sm:col-span-2" label={type === 'distributor' ? 'Tell us about your business' : 'Message'} value={f.message} onChange={set('message')} error={errors.message} rows={5} />
      {state.error && <p className="text-sm text-[#9B2C2C] sm:col-span-2" role="alert">{state.error}</p>}
      <div className="sm:col-span-2"><Button type="submit" size="lg" loading={state.status === 'loading'} className="!rounded-lg !bg-black uppercase hover:!bg-pink">{type === 'distributor' ? 'Submit enquiry' : 'Send message'}</Button></div>
    </form>
  );
}

export function ContactPage() {
  const { store } = useStore();
  const s = store?.settings.store;
  useSeo({ title: `Contact Us — ${s?.name || 'Qirevane'}`, description: 'Questions about an order or a product? Get in touch.' });
  return (
    <Wrap className="pb-10">
      <PageTitle title="Contact Us" crumbs={[{ label: 'Contact Us' }]} />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.6fr]">
        <div className="space-y-4">
          <p className="text-[15px] text-mist">Questions about an order, a product or your routine? Our team replies within one business day.</p>
          {s && [
            { icon: 'mail', label: 'Email', value: s.email, href: `mailto:${s.email}` },
            { icon: 'phone', label: 'Phone / WhatsApp', value: s.phone, href: `tel:${s.phone.replace(/\s/g, '')}` },
            { icon: 'pin', label: 'Address', value: s.address },
            { icon: 'chat', label: 'Support hours', value: s.support_hours },
          ].filter((x) => x.value).map((x) => (
            <div key={x.label} className="flex items-start gap-4 rounded-[22px] border border-line bg-white p-5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-pink-wash text-pink"><Icon name={x.icon} /></span>
              <div><p className="text-[13px] font-semibold uppercase tracking-wide text-mist">{x.label}</p>{x.href ? <a href={x.href} className="text-[16px] font-semibold text-forest hover:text-pink">{x.value}</a> : <p className="text-[16px] font-semibold text-forest">{x.value}</p>}</div>
            </div>
          ))}
        </div>
        <EnquiryForm type="contact" />
      </div>
    </Wrap>
  );
}

export function DistributorPage() {
  const { store } = useStore();
  useSeo({ title: `Become a Distributor — ${store?.settings.store.name || 'Qirevane'}`, description: 'Partner with us as a distributor or retailer.' });
  return (
    <Wrap className="pb-10">
      <PageTitle title="Become a Distributor" crumbs={[{ label: 'Become a Distributor' }]} />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.6fr]">
        <div className="rounded-[22px] bg-black p-7 text-white">
          <p className="text-[22px] font-bold">Grow with us</p>
          <p className="mt-3 text-[15px] text-white/75">We partner with distributors, pharmacies and beauty retailers across India.</p>
          <ul className="mt-6 space-y-3 text-[15px]">
            {['Attractive margins on a fast-moving range', 'Marketing and merchandising support', 'Dedicated partner manager', 'Reliable supply and quick replenishment'].map((t) => (
              <li key={t} className="flex items-start gap-3"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-pink"><Icon name="check" className="h-3.5 w-3.5" /></span>{t}</li>
            ))}
          </ul>
        </div>
        <EnquiryForm type="distributor" />
      </div>
    </Wrap>
  );
}
