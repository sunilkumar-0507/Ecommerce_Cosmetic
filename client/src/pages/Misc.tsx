import { Link, useParams } from 'react-router-dom';
import { storeApi } from '../api/store';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useStore } from '../context/StoreContext';
import { EmptyState, Skeleton } from '../components/ui';
import { PageTitle, Wrap } from '../components/layout/Sections';
import { date } from '../lib/format';

export function PolicyPage({ slug: fixedSlug }: { slug?: string }) {
  const params = useParams();
  const slug = fixedSlug || params.slug || '';
  const { store } = useStore();
  const name = store?.settings.store.name || 'Qirevane';
  const { data, loading, error } = useAsync(() => storeApi.page(slug), [slug]);
  useSeo(data ? { title: `${data.title} — ${name}`, description: data.seo_description } : error ? { title: `Page not found — ${name}`, noindex: true } : null);
  if (loading) return <Wrap className="max-w-3xl py-14"><Skeleton className="h-10 w-2/3" /><Skeleton className="mt-6 h-64" /></Wrap>;
  if (error || !data) return <NotFound />;
  return (
    <Wrap className="pb-12">
      <div className="mx-auto max-w-3xl">
        <PageTitle title={data.title} crumbs={[{ label: data.title }]} />
        <p className="mb-8 text-xs text-mist">Last updated {date(data.updated_at)}</p>
        {/* body_html is sanitised on the server before storage */}
        <div className="prose-q rounded-[22px] border border-line bg-white p-6 sm:p-10" dangerouslySetInnerHTML={{ __html: data.body_html }} />
      </div>
    </Wrap>
  );
}

export function NotFound() {
  useSeo({ title: 'Page not found', noindex: true });
  return (
    <Wrap className="py-20">
      <EmptyState icon="search" title="We couldn’t find that page" body="It may have moved, or the link may be incorrect."
        action={<div className="flex flex-wrap justify-center gap-3"><Link to="/" className="inline-flex h-11 items-center rounded-lg bg-black px-6 text-sm font-bold uppercase text-white hover:bg-pink">Go home</Link><Link to="/all-products" className="inline-flex h-11 items-center rounded-lg border border-forest px-6 text-sm font-bold uppercase text-forest hover:border-pink hover:text-pink">Shop all</Link></div>} />
    </Wrap>
  );
}
