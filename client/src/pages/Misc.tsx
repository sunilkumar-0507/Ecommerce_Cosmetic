import { Link, useParams } from 'react-router-dom';
import { storeApi } from '../api/store';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { ButtonLink, Container, EmptyState, Skeleton } from '../components/ui';
import { date } from '../lib/format';

export function PolicyPage() {
  const { slug = '' } = useParams();
  const { data, loading, error } = useAsync(() => storeApi.page(slug), [slug]);
  useSeo(data ? { title: `${data.title} — Qirevane`, description: data.seo_description } : error ? { title: 'Page not found — Qirevane', noindex: true } : null);
  if (loading) return <Container className="max-w-3xl py-14"><Skeleton className="h-10 w-2/3" /><Skeleton className="mt-6 h-64" /></Container>;
  if (error || !data) return <NotFound />;
  return (
    <Container className="max-w-3xl py-12 sm:py-16">
      <nav aria-label="Breadcrumb" className="mb-4 text-[13px] text-mist"><Link to="/" className="hover:text-forest">Home</Link> / <span className="text-forest">{data.title}</span></nav>
      <h1 className="font-serif text-4xl font-light text-forest sm:text-5xl">{data.title}</h1>
      <p className="mt-2 text-xs text-mist">Last updated {date(data.updated_at)}</p>
      {/* body_html is sanitised on the server before storage */}
      <div className="prose-q mt-8" dangerouslySetInnerHTML={{ __html: data.body_html }} />
    </Container>
  );
}

export function NotFound() {
  useSeo({ title: 'Page not found — Qirevane', noindex: true });
  return (
    <Container className="py-20">
      <EmptyState icon="leaf" title="We couldn’t find that page" body="It may have moved, or the link may be incorrect." action={<div className="flex flex-wrap justify-center gap-3"><ButtonLink to="/">Go home</ButtonLink><ButtonLink to="/shop" variant="secondary">Shop all</ButtonLink></div>} />
    </Container>
  );
}
