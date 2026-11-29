import { useEffect, useState } from 'react';
import { adminApi } from '../api';
import { ApiError } from '../../api/client';
import { useAsync } from '../../lib/useAsync';
import { useToast } from '../../context/ToastContext';
import { Button, Checkbox, ErrorState, Input, Skeleton, Textarea } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { Card, PageHeader, SingleImageField } from '../components/kit';
import { cx, dateTime, titleCase } from '../../lib/format';

const BLOCK_INFO: Record<string, { label: string; help: string }> = {
  announcement: { label: 'Announcement bar', help: 'Rotating messages at the very top of every page.' },
  hero: { label: 'Hero', help: 'The main campaign banner on the homepage.' },
  promo_banners: { label: 'Promotional banners', help: 'Up to four promo tiles on the homepage.' },
  featured_categories: { label: 'Featured categories', help: 'Category tiles on the homepage.' },
  home_collections: { label: 'Homepage collections', help: 'Product rows built from rules (flags or a category) — never hand-picked code.' },
  routine_promo: { label: 'Routine builder promo', help: 'The prominent “Build your routine” section.' },
  finder_promo: { label: 'Product finder promo', help: 'The “Find my products” section.' },
  benefits: { label: 'Product benefits', help: 'Brand benefit highlights.' },
  brand_story: { label: 'Brand story', help: 'About-the-brand section.' },
  trust: { label: 'Trust & service', help: 'Delivery, returns and support highlights under the hero.' },
  testimonials: { label: 'Testimonials', help: 'Uses approved customer reviews only. Set how many to show (0 hides the section).' },
  faqs: { label: 'FAQs', help: 'Homepage FAQ accordion (also published as FAQ structured data).' },
  newsletter: { label: 'Newsletter', help: 'Newsletter signup copy.' },
  footer: { label: 'Footer', help: 'Footer blurb, link columns, social links and legal line.' },
  pledges: { label: 'Our pledges', help: 'The “Our pledges” cards and the Cruelty-free / Clean badges on the homepage.' },
  disclaimer: { label: 'Product disclaimer', help: 'Safety disclaimer shown at the bottom of every product page.' },
};
/** Blocks from the earlier homepage design that the current storefront no longer shows. */
const UNUSED = new Set(['hero', 'promo_banners', 'featured_categories', 'routine_promo', 'finder_promo', 'benefits']);

/** Select options for known enum fields (must match server schemas). */
const ENUMS: Record<string, string[]> = {
  tone: ['sage', 'clay', 'ivory', 'forest'],
  icon: ['leaf', 'drop', 'shield', 'sparkle', 'recycle', 'flask', 'truck', 'return', 'lock', 'chat', 'cash'],
  style: ['rail', 'grid'],
  network: ['instagram', 'youtube', 'facebook', 'x', 'pinterest', 'linkedin'],
  type: ['flag', 'category'],
};
const FLAG_VALUES = ['bestseller', 'new', 'featured', 'sale', 'combo'];

/** Templates for new array items, by array key. */
const TEMPLATES: Record<string, unknown> = {
  messages: { text: '', href: '' },
  items_promo_banners: { eyebrow: '', title: '', body: '', image_url: '', image_alt: '', cta_label: '', cta_href: '', tone: 'sage', enabled: true },
  items_home_collections: { title: '', subtitle: '', rule: { type: 'flag', value: 'bestseller' }, limit: 10, style: 'rail', enabled: true },
  items_pledges: { title: '', body: '', icon: 'shield' },
  items_disclaimer: '',
  badges: { title: '', body: '' },
  items_benefits: { title: '', body: '', icon: 'leaf' },
  items_trust: { title: '', body: '', icon: 'truck' },
  items_faqs: { q: '', a: '' },
  columns: { title: '', links: [] },
  links: { label: '', href: '/' },
  socials: { network: 'instagram', href: 'https://' },
};

const LONG = new Set(['body', 'subtitle', 'a', 'blurb']);

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

function FieldEditor({ name, value, onChange, path, block, categories, error }: { name: string; value: Json; onChange: (v: Json) => void; path: string; block: string; categories: { id: number; name: string; slug: string }[]; error: (p: string) => string | undefined }) {
  const label = titleCase(name);
  if (name === 'category_ids' && Array.isArray(value)) {
    return (
      <fieldset><legend className="mb-2 text-[13px] font-semibold text-forest">Categories to feature (in order)</legend>
        <div className="grid gap-2 sm:grid-cols-2">{categories.map((c) => <Checkbox key={c.id} label={c.name} checked={(value as number[]).includes(c.id)} onChange={(on) => onChange(on ? [...(value as number[]), c.id] : (value as number[]).filter((x) => x !== c.id))} />)}</div>
      </fieldset>
    );
  }
  if (typeof value === 'boolean') return <Checkbox label={label} checked={value} onChange={onChange} />;
  if (typeof value === 'number') return <Input label={label} inputMode="numeric" value={String(value)} onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '') || 0))} error={error(path)} />;
  if (typeof value === 'string') {
    if (name.endsWith('image_url')) return <SingleImageField label={label} value={value} onChange={onChange} />;
    if (ENUMS[name]) return <label className="block"><span className="mb-1.5 block text-[13px] font-semibold text-forest">{label}</span><select value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm">{ENUMS[name].map((o) => <option key={o}>{o}</option>)}</select></label>;
    if (LONG.has(name)) return <Textarea label={label} value={value} onChange={(e) => onChange(e.target.value)} error={error(path)} rows={name === 'body' && block === 'brand_story' ? 6 : 3} />;
    return <Input label={label} value={value} onChange={(e) => onChange(e.target.value)} error={error(path)} hint={name.endsWith('href') ? 'A path like /shop or a full https:// URL' : undefined} />;
  }
  if (Array.isArray(value)) {
    const tplKey = name === 'items' ? `items_${block}` : name;
    const tpl = TEMPLATES[tplKey];
    const move = (i: number, d: number) => { const n = [...value]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
    return (
      <fieldset className="space-y-3">
        <legend className="text-[13px] font-semibold text-forest">{label}</legend>
        {value.map((item, i) => (
          <div key={i} className="rounded-xl border border-line bg-ivory/40 p-4">
            <div className="mb-3 flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-mist">#{i + 1}</span>
              <div className="flex gap-1">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white disabled:opacity-30" aria-label="Move up"><Icon name="chevron-up" className="h-4 w-4" /></button>
                <button type="button" disabled={i === value.length - 1} onClick={() => move(i, 1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white disabled:opacity-30" aria-label="Move down"><Icon name="chevron-down" className="h-4 w-4" /></button>
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid h-8 w-8 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label="Remove"><Icon name="trash" className="h-4 w-4" /></button>
              </div>
            </div>
            <FieldEditor name={name.replace(/s$/, '')} value={item} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))} path={`${path}.${i}`} block={block} categories={categories} error={error} />
          </div>
        ))}
        {tpl !== undefined && <Button type="button" size="sm" variant="secondary" onClick={() => onChange([...value, structuredClone(tpl) as Json])}><Icon name="plus" className="h-4 w-4" />Add</Button>}
      </fieldset>
    );
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, Json>;
    if (name === 'rule') {
      const isFlag = obj.type === 'flag';
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="mb-1.5 block text-[13px] font-semibold text-forest">Collection rule</span><select value={String(obj.type)} onChange={(e) => onChange({ type: e.target.value, value: e.target.value === 'flag' ? 'bestseller' : categories[0]?.slug || '' })} className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm"><option value="flag">Product flag</option><option value="category">Category</option></select></label>
          <label className="block"><span className="mb-1.5 block text-[13px] font-semibold text-forest">{isFlag ? 'Flag' : 'Category'}</span><select value={String(obj.value)} onChange={(e) => onChange({ ...obj, value: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm">{isFlag ? FLAG_VALUES.map((f) => <option key={f} value={f}>{titleCase(f)}</option>) : categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
        </div>
      );
    }
    return <div className="grid gap-4 sm:grid-cols-2">{Object.entries(obj).map(([k, v]) => <div key={k} className={cx((Array.isArray(v) || LONG.has(k) || k.endsWith('image_url') || k === 'rule' || k === 'title') && 'sm:col-span-2')}><FieldEditor name={k} value={v} onChange={(nv) => onChange({ ...obj, [k]: nv })} path={path ? `${path}.${k}` : k} block={block} categories={categories} error={error} /></div>)}</div>;
  }
  return null;
}

function PagesEditor() {
  const toast = useToast();
  const list = useAsync(() => adminApi.pages(), []);
  const [slug, setSlug] = useState<string | null>(null);
  const [p, setP] = useState<{ title: string; body_html: string; seo_description: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (!slug) return; adminApi.page(slug).then((r) => setP({ title: r.title, body_html: r.body_html, seo_description: r.seo_description || '' })).catch((e) => toast(e.message, 'error')); }, [slug, toast]);
  return (
    <Card title="Policy & information pages">
      <div className="flex flex-wrap gap-2">{list.data?.items.map((x) => <Button key={x.slug} size="sm" variant={slug === x.slug ? 'primary' : 'secondary'} onClick={() => { setP(null); setSlug(x.slug); }}>{x.title}</Button>)}</div>
      {slug && p && (
        <div className="mt-5 space-y-4">
          <Input label="Title" value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} />
          <Textarea label="Content (HTML)" rows={12} value={p.body_html} onChange={(e) => setP({ ...p, body_html: e.target.value })} hint="Allowed: <p>, <h2>, <h3>, <ul>, <ol>, <li>, <strong>, <em>, <a>, <blockquote>. Everything else is stripped on save." />
          <Input label="SEO description" optional maxLength={170} value={p.seo_description} onChange={(e) => setP({ ...p, seo_description: e.target.value })} />
          <div className="flex gap-2"><Button loading={saving} onClick={async () => { setSaving(true); try { await adminApi.savePage(slug, p); toast('Page saved'); list.reload(); } catch (e) { toast((e as Error).message, 'error'); } finally { setSaving(false); } }}>Save page</Button><a href={`/pages/${slug}`} target="_blank" rel="noopener" className="inline-flex h-11 items-center px-4 text-sm font-semibold text-forest underline">Preview</a></div>
        </div>
      )}
    </Card>
  );
}

export default function Content() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => adminApi.content(), []);
  const cats = useAsync(() => adminApi.categories(), []);
  const [active, setActive] = useState('announcement');
  const [draft, setDraft] = useState<Json | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => { if (data) { setDraft(structuredClone((data.blocks[active] ?? null) as Json)); setErrors({}); } }, [data, active]);

  if (loading) return <Skeleton className="h-96 rounded-2xl" />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const categories = (cats.data?.items || []).filter((c) => c.status === 'active').map((c) => ({ id: c.id, name: c.parent_name ? `${c.parent_name} › ${c.name}` : c.name, slug: c.slug }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.blocks[active] ?? null);

  const save = async () => {
    setSaving(true); setErrors({});
    try { await adminApi.saveContent(active, draft); toast('Saved — the storefront updates within 30 seconds'); setSavedAt(new Date().toISOString()); reload(); }
    catch (e) { const ae = e as ApiError; setErrors(ae.fields || {}); toast(ae.message, 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <PageHeader title="Content" crumbs={[{ label: 'Content' }]} subtitle="Homepage and site-wide content. Changes go live without a code change or redeploy." />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Content blocks"><ul className="space-y-1">{data.keys.filter((k) => !UNUSED.has(k)).map((k) => <li key={k}><button onClick={() => { if (!dirty || confirm('Discard unsaved changes?')) setActive(k); }} className={cx('w-full rounded-xl px-3 py-2 text-left text-sm', k === active ? 'bg-forest text-ivory' : 'text-forest hover:bg-white')}>{BLOCK_INFO[k]?.label || titleCase(k)}</button></li>)}</ul></nav>
        <div className="space-y-6">
          <Card title={BLOCK_INFO[active]?.label || titleCase(active)} actions={<div className="flex items-center gap-3">{savedAt && !dirty && <span className="text-xs text-mist">Saved {dateTime(savedAt)}</span>}<Button size="sm" loading={saving} disabled={!dirty} onClick={save}>Save</Button></div>}>
            <p className="mb-5 text-sm text-mist">{BLOCK_INFO[active]?.help}</p>
            {Object.keys(errors).length > 0 && <ul className="mb-4 rounded-xl bg-[#F6DEDE] px-4 py-3 text-[13px] text-[#8A2626]">{Object.entries(errors).map(([k, v]) => <li key={k}><strong>{k}</strong>: {v}</li>)}</ul>}
            {draft == null ? <p className="text-sm text-mist">This block has no content yet. Run the seed script, or contact a developer to initialise it.</p>
              : <FieldEditor name={active} value={draft} onChange={setDraft} path="" block={active} categories={categories} error={(p) => errors[p]} />}
          </Card>
          <PagesEditor />
        </div>
      </div>
    </div>
  );
}
