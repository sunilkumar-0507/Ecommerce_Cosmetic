import { useEffect } from 'react';

interface Seo {
  title: string;
  description?: string | null;
  canonical?: string | null;
  image?: string | null;
  type?: 'website' | 'product';
  noindex?: boolean;
  jsonLd?: object | null;
}

function setMeta(attr: 'name' | 'property', key: string, value: string | null | undefined) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!value) { el?.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', value);
}

const absolute = (u?: string | null) => (!u ? null : /^https?:\/\//.test(u) ? u : `${window.location.origin}${u}`);

/**
 * Client-side head management for SPA navigation. In production the server also
 * renders these tags into the initial HTML for product and category pages.
 * Each tag is set (or replaced) once, so metadata is never duplicated.
 */
export function useSeo(seo: Seo | null) {
  useEffect(() => {
    if (!seo) return;
    document.title = seo.title;
    const canonical = seo.canonical || `${window.location.origin}${window.location.pathname}`;
    setMeta('name', 'description', seo.description);
    setMeta('property', 'og:title', seo.title);
    setMeta('property', 'og:description', seo.description);
    setMeta('property', 'og:type', seo.type || 'website');
    setMeta('property', 'og:url', canonical);
    setMeta('property', 'og:image', absolute(seo.image));
    setMeta('name', 'robots', seo.noindex ? 'noindex' : null);

    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = canonical;

    document.head.querySelectorAll('script[data-seo]').forEach((s) => s.remove());
    if (seo.jsonLd) {
      const s = document.createElement('script');
      s.type = 'application/ld+json';
      s.dataset.seo = 'page';
      s.text = JSON.stringify(seo.jsonLd);
      document.head.appendChild(s);
    }
  }, [seo?.title, seo?.description, seo?.canonical, seo?.image, seo?.noindex, JSON.stringify(seo?.jsonLd ?? null)]); // eslint-disable-line react-hooks/exhaustive-deps
}
