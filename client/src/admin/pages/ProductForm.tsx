import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { adminApi, type AdminProduct, type AttributeOption } from '../api';
import { ApiError } from '../../api/client';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useStore } from '../../context/StoreContext';
import { Badge, Button, Checkbox, ErrorState, Input, Select, Skeleton, Textarea } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { Card, ImageListEditor, PageHeader, SingleImageField, fromInputDate, rupees, toInputDate } from '../components/kit';
import { cx, dateTime, money, slugify } from '../../lib/format';

/** Must match server ROUTINE_STEPS (server/src/lib/recommend.js). */
const ROUTINE_STEPS: Record<string, { step: string; label: string }[]> = {
  skincare: [{ step: 'cleanse', label: 'Cleanse' }, { step: 'treat', label: 'Treat (serum)' }, { step: 'moisturize', label: 'Moisturise' }, { step: 'protect', label: 'Protect (SPF)' }, { step: 'exfoliate', label: 'Exfoliate' }],
  haircare: [{ step: 'shampoo', label: 'Shampoo' }, { step: 'condition', label: 'Condition' }, { step: 'scalp', label: 'Scalp care' }, { step: 'hair-treat', label: 'Treatment / mask' }],
  bodycare: [{ step: 'body-cleanse', label: 'Body cleanse' }, { step: 'body-moisturize', label: 'Body moisturise' }, { step: 'body-exfoliate', label: 'Body exfoliate' }, { step: 'body-treat', label: 'Body treatment' }],
};
const ATTR_GROUPS: { type: AttributeOption['type']; label: string; help: string }[] = [
  { type: 'skin_type', label: 'Skin types', help: 'Used by filters, Product Finder and Routine Builder. Tag “All skin types” for universal products.' },
  { type: 'hair_type', label: 'Hair types', help: 'For haircare products.' },
  { type: 'benefit', label: 'Benefits', help: 'Only tag benefits supported by the formula.' },
  { type: 'preference', label: 'Formulation preferences', help: 'E.g. fragrance-free, vegan. Must be accurate.' },
];

interface VariantF { id?: number; name: string; sku: string; regular_price: string; sale_price: string; stock_quantity: string; is_active: boolean; existingStock?: number }
interface F {
  name: string; slug: string; sku: string; short_description: string; description_html: string; category_id: string; care_category: string;
  regular_price: string; sale_price: string; sale_starts_at: string; sale_ends_at: string; stock_quantity: string; low_stock_threshold: string; size_label: string;
  status: 'draft' | 'published' | 'archived'; is_featured: boolean; is_bestseller: boolean; is_new_arrival: boolean; ingredients: string; usage_instructions: string;
  routine_step: string; routine_time: string; images: { url: string; alt: string }[]; variants: VariantF[]; attribute_option_ids: number[]; related: { id: number; name: string }[];
  seo_title: string; seo_description: string; canonical_url: string; og_image_url: string;
  tagline: string; badge: string; is_combo: boolean; combo_items: ComboItemF[]; ingredient_ids: number[]; key_benefits: string; suitable_for: string; faqs: { q: string; a: string }[];
}
interface ComboItemF { id: number; name: string; quantity: number; price: number }
const BADGE_OPTIONS = ['TRENDING', 'NEW', 'NEW LAUNCH', 'BEST SELLER', 'MOST LOVED', 'POPULAR', 'LIMITED STOCK'];
const BLANK: F = {
  name: '', slug: '', sku: '', short_description: '', description_html: '', category_id: '', care_category: 'skincare', regular_price: '', sale_price: '', sale_starts_at: '', sale_ends_at: '',
  stock_quantity: '0', low_stock_threshold: '', size_label: '', status: 'draft', is_featured: false, is_bestseller: false, is_new_arrival: false, ingredients: '', usage_instructions: '',
  routine_step: '', routine_time: '', images: [], variants: [], attribute_option_ids: [], related: [], seo_title: '', seo_description: '', canonical_url: '', og_image_url: '',
  tagline: '', badge: '', is_combo: false, combo_items: [], ingredient_ids: [], key_benefits: '', suitable_for: '', faqs: [],
};

function fromProduct(p: AdminProduct): F {
  return {
    name: p.name, slug: p.slug, sku: p.sku, short_description: p.short_description || '', description_html: p.description_html || '', category_id: String(p.category_id), care_category: p.care_category,
    regular_price: rupees(p.regular_price_paise), sale_price: rupees(p.sale_price_paise), sale_starts_at: toInputDate(p.sale_starts_at), sale_ends_at: toInputDate(p.sale_ends_at),
    stock_quantity: String(p.stock_quantity), low_stock_threshold: p.low_stock_threshold == null ? '' : String(p.low_stock_threshold), size_label: p.size_label || '', status: p.status as F['status'],
    is_featured: !!p.is_featured, is_bestseller: !!p.is_bestseller, is_new_arrival: !!p.is_new_arrival, ingredients: p.ingredients || '', usage_instructions: p.usage_instructions || '',
    routine_step: p.routine_step || '', routine_time: p.routine_time || '', images: p.images.map((i) => ({ url: i.url, alt: i.alt })),
    variants: p.variants.map((v) => ({ id: v.id, name: v.name, sku: v.sku, regular_price: rupees(v.regular_price_paise), sale_price: rupees(v.sale_price_paise ?? null), stock_quantity: String(v.stock_quantity), existingStock: v.stock_quantity, is_active: !!v.is_active })),
    attribute_option_ids: p.attribute_option_ids, related: p.related.map((r) => ({ id: r.id, name: r.name })),
    seo_title: p.seo_title || '', seo_description: p.seo_description || '', canonical_url: p.canonical_url || '', og_image_url: p.og_image_url || '',
    tagline: p.tagline || '', badge: p.badge || '', is_combo: !!p.is_combo, ingredient_ids: p.ingredient_ids || [], key_benefits: p.key_benefits || '', suitable_for: p.suitable_for || '', faqs: p.faqs || [],
    combo_items: (p.combo_items || []).map((c) => ({ id: c.product_id, name: c.name, quantity: c.quantity, price: c.sale_price_paise ?? c.regular_price_paise })),
  };
}

export function validateProduct(f: F): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.name.trim().length < 2) e.name = 'Enter a product name';
  if (f.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug)) e.slug = 'Use lowercase letters, numbers and single dashes';
  if (!/^[A-Za-z0-9][A-Za-z0-9-_]{1,63}$/.test(f.sku.trim())) e.sku = 'Enter a SKU (letters, numbers, dashes)';
  if (!f.category_id) e.category_id = 'Choose a category';
  const reg = Number(f.regular_price);
  if (!f.variants.length && !(reg > 0)) e.regular_price = 'Enter a price greater than zero';
  if (f.sale_price && !(Number(f.sale_price) < reg)) e.sale_price = 'Sale price must be lower than the regular price';
  if (f.sale_starts_at && f.sale_ends_at && f.sale_ends_at <= f.sale_starts_at) e.sale_ends_at = 'End must be after start';
  if (!/^\d+$/.test(f.stock_quantity || '0')) e.stock_quantity = 'Whole number, 0 or more';
  if (f.low_stock_threshold && !/^\d+$/.test(f.low_stock_threshold)) e.low_stock_threshold = 'Whole number';
  if (f.status === 'published' && !f.images.length) e.images = 'Add at least one image before publishing';
  if (f.routine_time && !f.routine_step) e.routine_time = 'Choose a routine step first';
  const skus = new Set([f.sku.trim().toUpperCase()]);
  f.variants.forEach((v, i) => {
    if (!v.name.trim()) e[`variants.${i}.name`] = 'Name required';
    if (!/^[A-Za-z0-9][A-Za-z0-9-_]{1,63}$/.test(v.sku.trim())) e[`variants.${i}.sku`] = 'Valid SKU required';
    else if (skus.has(v.sku.trim().toUpperCase())) e[`variants.${i}.sku`] = 'SKU must be unique';
    skus.add(v.sku.trim().toUpperCase());
    if (!(Number(v.regular_price) > 0)) e[`variants.${i}.regular_price`] = 'Price required';
    if (v.sale_price && !(Number(v.sale_price) < Number(v.regular_price))) e[`variants.${i}.sale_price`] = 'Must be below price';
  });
  if (f.status === 'published' && f.variants.length && !f.variants.some((v) => v.is_active)) e.variants = 'At least one size must be active';
  if (f.canonical_url && !/^https?:\/\//.test(f.canonical_url)) e.canonical_url = 'Use a full URL starting with https://';
  if (f.is_combo && f.status === 'published' && f.combo_items.length < 2) e.combo_items = 'Add at least two products to the combo';
  f.faqs.forEach((q, i) => { if (!q.q.trim() || !q.a.trim()) e[`faqs.${i}`] = 'Enter both a question and an answer'; });
  return e;
}

function toPayload(f: F) {
  const variants = f.variants.map((v) => ({ ...(v.id ? { id: v.id } : {}), name: v.name.trim(), sku: v.sku.trim().toUpperCase(), regular_price: Number(v.regular_price), sale_price: v.sale_price === '' ? null : Number(v.sale_price), stock_quantity: Number(v.stock_quantity || 0), is_active: v.is_active }));
  const cheapest = variants.filter((v) => v.is_active).sort((a, b) => (a.sale_price ?? a.regular_price) - (b.sale_price ?? b.regular_price))[0];
  return {
    name: f.name.trim(), slug: f.slug.trim(), sku: f.sku.trim().toUpperCase(), short_description: f.short_description.trim(), description_html: f.description_html,
    category_id: Number(f.category_id), care_category: f.care_category,
    // For products with sizes, the product-level price mirrors the cheapest active size (the server keeps them in sync).
    regular_price: cheapest ? cheapest.regular_price : Number(f.regular_price), sale_price: cheapest ? cheapest.sale_price : f.sale_price === '' ? null : Number(f.sale_price),
    sale_starts_at: fromInputDate(f.sale_starts_at), sale_ends_at: fromInputDate(f.sale_ends_at), stock_quantity: Number(f.stock_quantity || 0),
    low_stock_threshold: f.low_stock_threshold === '' ? null : Number(f.low_stock_threshold), size_label: f.size_label, status: f.status,
    is_featured: f.is_featured, is_bestseller: f.is_bestseller, is_new_arrival: f.is_new_arrival, ingredients: f.ingredients, usage_instructions: f.usage_instructions,
    routine_step: f.routine_step || null, routine_time: f.routine_time || null, images: f.images, variants, attribute_option_ids: f.attribute_option_ids,
    related_product_ids: f.related.map((r) => r.id), seo_title: f.seo_title, seo_description: f.seo_description, canonical_url: f.canonical_url, og_image_url: f.og_image_url,
    tagline: f.tagline, badge: f.badge, is_combo: f.is_combo, combo_items: f.is_combo ? f.combo_items.map((c) => ({ product_id: c.id, quantity: c.quantity })) : [],
    ingredient_ids: f.ingredient_ids, key_benefits: f.key_benefits, suitable_for: f.suitable_for, faqs: f.faqs.map((q) => ({ q: q.q.trim(), a: q.a.trim() })),
  };
}

const SECTIONS = [['basics', 'Basics'], ['storefront', 'Storefront display'], ['combo', 'Combo contents'], ['media', 'Images'], ['pricing', 'Pricing'], ['inventory', 'Inventory & sizes'], ['attributes', 'Attributes'], ['details', 'Ingredients & usage'], ['merch', 'Merchandising'], ['seo', 'SEO']] as const;

function RelatedPicker({ value, onChange, excludeId }: { value: { id: number; name: string }[]; onChange: (v: { id: number; name: string }[]) => void; excludeId?: number }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{ id: number; name: string }[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => adminApi.products({ q: q.trim(), limit: 8, status: 'published' }).then((r) => setResults(r.items.map((p) => ({ id: p.id, name: p.name })))).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2">{value.map((r) => <span key={r.id} className="inline-flex items-center gap-1 rounded-full bg-sage-wash px-3 py-1 text-sm text-forest">{r.name}<button type="button" onClick={() => onChange(value.filter((x) => x.id !== r.id))} aria-label={`Remove ${r.name}`}><Icon name="close" className="h-3.5 w-3.5" /></button></span>)}</div>
      {value.length < 8 && <Input label="Add related products" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search published products…" hint="Shown as “Pairs well with”. If empty, similar products are chosen automatically." />}
      {results.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
          {results.filter((r) => r.id !== excludeId && !value.some((v) => v.id === r.id)).map((r) => <li key={r.id}><button type="button" onClick={() => { onChange([...value, r]); setQ(''); }} className="w-full px-3 py-2 text-left text-sm hover:bg-ivory">{r.name}</button></li>)}
        </ul>
      )}
    </div>
  );
}

/** Search single (non-combo) products and add them to a combo with a quantity. */
function ComboPicker({ value, onChange, excludeId, readOnly }: { value: ComboItemF[]; onChange: (v: ComboItemF[]) => void; excludeId?: number; readOnly?: boolean }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<ComboItemF[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => adminApi.products({ q: q.trim(), limit: 8, kind: 'single' })
      .then((r) => setResults(r.items.map((p) => ({ id: p.id, name: p.name, quantity: 1, price: p.effective_price })))).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  const total = value.reduce((s, c) => s + c.price * c.quantity, 0);
  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-3 divide-y divide-line rounded-xl border border-line">
          {value.map((c, i) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="flex-1 font-medium text-forest">{c.name}</span>
              <span className="text-mist">{money(c.price)}</span>
              <label className="flex items-center gap-1 text-xs text-mist">Qty
                <input type="number" min={1} max={20} value={c.quantity} disabled={readOnly} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, quantity: Math.max(1, Math.min(20, Number(e.target.value) || 1)) } : x)))} className="h-8 w-14 rounded-lg border border-line px-2 text-sm" />
              </label>
              {!readOnly && <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid h-8 w-8 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label={`Remove ${c.name}`}><Icon name="trash" className="h-4 w-4" /></button>}
            </li>
          ))}
          <li className="flex justify-between bg-ivory-deep/60 px-3 py-2 text-sm"><span className="font-semibold text-forest">Bought separately</span><span className="font-semibold text-forest">{money(total)}</span></li>
        </ul>
      )}
      {!readOnly && value.length < 12 && <Input label="Add products to this combo" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products by name or SKU…" />}
      {results.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
          {results.filter((r) => r.id !== excludeId && !value.some((v) => v.id === r.id)).map((r) => <li key={r.id}><button type="button" onClick={() => { onChange([...value, r]); setQ(''); }} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-ivory-deep"><span>{r.name}</span><span className="text-mist">{money(r.price)}</span></button></li>)}
        </ul>
      )}
    </div>
  );
}

export default function ProductForm() {
  const { id } = useParams();
  const isNew = !id;
  const pid = id ? Number(id) : undefined;
  const nav = useNavigate();
  const toast = useToast();
  const { can } = useAuth();
  const { store } = useStore();
  const readOnly = !can('products.write');
  const existing = useAsync(() => (pid ? adminApi.product(pid) : Promise.resolve(null)), [pid]);
  const cats = useAsync(() => adminApi.categories(), []);
  const attrs = useAsync(() => adminApi.attributes(), []);
  const ingredients = useAsync(() => adminApi.ingredients(), []);
  const [sp] = useSearchParams();
  const [f, setF] = useState<F>(() => (sp.get('combo') === '1' ? { ...BLANK, is_combo: true, size_label: 'Kit' } : BLANK));
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState<{ available: boolean; suggestion: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [newAttr, setNewAttr] = useState<Record<string, string>>({});

  useEffect(() => { if (existing.data) { setF(fromProduct(existing.data)); setSlugTouched(true); } }, [existing.data]);
  useEffect(() => { if (!slugTouched) setF((x) => ({ ...x, slug: slugify(x.name) })); }, [f.name, slugTouched]);
  useEffect(() => {
    if (!f.slug) { setSlugState(null); return; }
    const t = setTimeout(() => adminApi.slugCheck(f.slug, pid).then((r) => setSlugState({ available: r.available, suggestion: r.suggestion })).catch(() => {}), 350);
    return () => clearTimeout(t);
  }, [f.slug, pid]);

  const set = <K extends keyof F>(k: K, v: F[K]) => { setF((x) => ({ ...x, [k]: v })); if (errors[k as string]) setErrors((e) => ({ ...e, [k as string]: '' })); };
  const inp = (k: keyof F) => ({ value: f[k] as string, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never), error: errors[k], disabled: readOnly });
  const setVariant = (i: number, patch: Partial<VariantF>) => set('variants', f.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  const selectedCat = cats.data?.items.find((c) => String(c.id) === f.category_id);
  const options = attrs.data?.items || [];

  const save = async (statusOverride?: F['status']) => {
    const next = statusOverride ? { ...f, status: statusOverride } : f;
    const errs = validateProduct(next);
    setErrors(errs);
    if (Object.keys(errs).length) { toast('Please fix the highlighted fields', 'error'); document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (slugState && !slugState.available && next.slug) { setErrors({ slug: `This slug is taken — try “${slugState.suggestion}”` }); return; }
    setSaving(true);
    try {
      const body = toPayload(next);
      const r = isNew ? await adminApi.createProduct(body) : await adminApi.updateProduct(pid!, body);
      toast(next.status === 'published' ? 'Saved and published — live on the storefront now' : 'Product saved');
      if (isNew) nav(`/admin/products/${r.id}`, { replace: true }); else existing.reload();
    } catch (e) {
      const ae = e as ApiError;
      const fieldErrs = { ...ae.fields };
      const d = ae.details as { field?: string } | undefined;
      if (d?.field) fieldErrs[d.field] = ae.message;
      setErrors(fieldErrs);
      toast(ae.message, 'error');
    } finally { setSaving(false); }
  };

  const addAttr = async (type: AttributeOption['type']) => {
    const label = (newAttr[type] || '').trim();
    if (label.length < 2) return;
    try { const r = await adminApi.createAttribute(type, label); attrs.reload(); set('attribute_option_ids', [...f.attribute_option_ids, r.id]); setNewAttr((x) => ({ ...x, [type]: '' })); }
    catch (e) { toast((e as Error).message, 'error'); }
  };

  const jsonLd = useMemo(() => {
    const price = f.variants.length ? Math.min(...f.variants.filter((v) => v.is_active).map((v) => Number(v.sale_price || v.regular_price) || 0)) : Number(f.sale_price || f.regular_price) || 0;
    return {
      '@context': 'https://schema.org', '@type': 'Product', name: f.name, sku: f.sku.toUpperCase(), description: f.seo_description || f.short_description,
      image: f.images.map((i) => i.url), brand: { '@type': 'Brand', name: store?.settings.store.name || 'Qirevane' }, category: selectedCat?.name,
      offers: { '@type': 'Offer', priceCurrency: 'INR', price: price.toFixed(2), availability: 'https://schema.org/' + ((f.variants.length ? f.variants.some((v) => Number(v.stock_quantity) > 0) : Number(f.stock_quantity) > 0) ? 'InStock' : 'OutOfStock') },
    };
  }, [f, selectedCat, store]);

  if (existing.loading || cats.loading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-96 rounded-2xl" /></div>;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;

  const p = existing.data;
  const title = isNew ? (f.is_combo ? 'Add combo' : 'Add product') : f.name || 'Edit product';
  const comboTotal = f.combo_items.reduce((s, c) => s + c.price * c.quantity, 0);
  const comboPrice = Math.round(Number(f.sale_price || f.regular_price || 0) * 100);
  const steps = ROUTINE_STEPS[f.care_category] || [];

  return (
    <div>
      <PageHeader title={title} crumbs={[f.is_combo ? { label: 'Combos', to: '/admin/combos' } : { label: 'Products', to: '/admin/products' }, { label: isNew ? 'New' : 'Edit' }]}
        subtitle={p && <>Created {dateTime(p.created_at)}{p.created_by_name ? ` by ${p.created_by_name}` : ''} · Updated {dateTime(p.updated_at)}{p.updated_by_name ? ` by ${p.updated_by_name}` : ''}</>}
        actions={<>
          {p?.status === 'published' && <a href={`/products/${p.slug}`} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-2 rounded-full border border-forest/25 px-4 text-[13px] font-semibold text-forest hover:bg-forest/5"><Icon name="external" className="h-4 w-4" />View live</a>}
          {!readOnly && <Button size="sm" variant="secondary" loading={saving} onClick={() => save()}>Save</Button>}
          {!readOnly && f.status !== 'published' && <Button size="sm" loading={saving} onClick={() => save('published')}>Save & publish</Button>}
        </>} />
      {readOnly && <p className="mb-4 rounded-xl bg-ivory-deep px-4 py-3 text-sm text-mist">You have read-only access to products.</p>}

      <div className="grid gap-6 xl:grid-cols-[180px_1fr_300px]">
        <nav className="hidden xl:block" aria-label="Form sections"><ul className="sticky top-24 space-y-1 text-sm">{SECTIONS.map(([k, l]) => <li key={k}><a href={`#s-${k}`} className="block rounded-lg px-3 py-1.5 text-mist hover:bg-white hover:text-forest">{l}</a></li>)}</ul></nav>

        <form className="min-w-0 space-y-6" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
          <Card title="Basics" className="scroll-mt-24"><div id="s-basics" className="-mt-14 pt-14" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input className="sm:col-span-2" label="Product name" {...inp('name')} />
              <div className="sm:col-span-2">
                <Input label="URL slug" value={f.slug} onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase()); }} error={errors.slug} disabled={readOnly}
                  hint={<span>/products/<strong>{f.slug || '…'}</strong>{slugState && (slugState.available ? <span className="ml-2 text-moss">✓ available</span> : <span className="ml-2 text-[#9B2C2C]">taken — <button type="button" className="underline" onClick={() => set('slug', slugState.suggestion)}>use {slugState.suggestion}</button></span>)}{slugTouched && !readOnly && <button type="button" className="ml-3 underline" onClick={() => { setSlugTouched(false); }}>Regenerate from name</button>}</span>} />
              </div>
              <Input label="SKU" {...inp('sku')} onChange={(e) => set('sku', e.target.value.toUpperCase())} />
              <Select label="Category" {...inp('category_id')} onChange={(e) => { const c = cats.data?.items.find((x) => String(x.id) === e.target.value); set('category_id', e.target.value); void c; }}>
                <option value="">Choose…</option>
                {cats.data?.items.filter((c) => c.status === 'active').map((c) => <option key={c.id} value={c.id}>{c.parent_name ? `${c.parent_name} › ${c.name}` : c.name}</option>)}
              </Select>
              <Select label="Care type" {...inp('care_category')} hint="Drives the Product Finder and Routine Builder.">
                <option value="skincare">Skincare</option><option value="haircare">Haircare</option><option value="bodycare">Bodycare</option>
              </Select>
              <Input label="Size label" optional {...inp('size_label')} placeholder="e.g. 50 ml" hint="Shown when the product has no size options." />
              <Textarea className="sm:col-span-2" label="Short description" {...inp('short_description')} maxLength={300} hint={`${f.short_description.length}/300 · shown on product cards`} />
              <Textarea className="sm:col-span-2" label="Full description" {...inp('description_html')} rows={7} hint="Basic formatting allowed: <p>, <strong>, <em>, <ul>/<li>, <h2>/<h3>, links. Anything else (scripts, styles, images) is removed on save." />
            </div>
          </Card>

          <Card title="Storefront display"><div id="s-storefront" className="-mt-14 pt-14" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input className="sm:col-span-2" label="Tagline" optional {...inp('tagline')} maxLength={160} placeholder="e.g. Hydrate today. Glow every day." hint="Short line under the product name on cards and the product page." />
              <div>
                <Input label="Badge" optional value={f.badge} onChange={(e) => set('badge', e.target.value.toUpperCase())} list="badge-options" maxLength={30} disabled={readOnly} placeholder="e.g. TRENDING" hint="Shown on the product image. Leave empty to use New / Best seller automatically." />
                <datalist id="badge-options">{BADGE_OPTIONS.map((b) => <option key={b} value={b} />)}</datalist>
              </div>
              <div className="flex flex-wrap items-end gap-1.5 pb-1">{BADGE_OPTIONS.map((b) => <button key={b} type="button" disabled={readOnly} onClick={() => set('badge', f.badge === b ? '' : b)} className={cx('rounded-md px-2 py-1 text-[11px] font-semibold', f.badge === b ? 'bg-pink text-white' : 'bg-ivory-deep text-forest hover:bg-pink-wash')}>{b}</button>)}</div>
              <Textarea className="sm:col-span-2" label="Key benefits" optional {...inp('key_benefits')} rows={4} hint="One benefit per line — shown as a ✓ list on the product page." />
              <Textarea className="sm:col-span-2" label="Suitable for" optional {...inp('suitable_for')} rows={2} placeholder="e.g. All skin types. Suitable for men and women." />
              <fieldset className="sm:col-span-2">
                <legend className="mb-1.5 text-[13px] font-semibold text-forest">Key ingredients</legend>
                <p className="mb-3 text-xs text-mist">Shown in the “Key Ingredients” tab and on each ingredient’s page. <Link to="/admin/ingredients" className="underline">Manage ingredients</Link></p>
                <div className="flex flex-wrap gap-2">
                  {(ingredients.data?.items || []).map((ing) => {
                    const on = f.ingredient_ids.includes(ing.id);
                    return <button key={ing.id} type="button" disabled={readOnly} aria-pressed={on} onClick={() => set('ingredient_ids', on ? f.ingredient_ids.filter((x) => x !== ing.id) : [...f.ingredient_ids, ing.id])} className={cx('rounded-full border px-3 py-1.5 text-sm transition', on ? 'border-pink bg-pink text-white' : 'border-line text-forest hover:border-pink')}>{ing.name}</button>;
                  })}
                  {ingredients.data?.items.length === 0 && <p className="text-sm text-mist">No ingredients yet.</p>}
                </div>
              </fieldset>
              <div className="sm:col-span-2">
                <div className="mb-2 flex items-center justify-between"><p className="text-[13px] font-semibold text-forest">Product FAQs</p>{!readOnly && f.faqs.length < 15 && <Button type="button" size="sm" variant="secondary" onClick={() => set('faqs', [...f.faqs, { q: '', a: '' }])}><Icon name="plus" className="h-4 w-4" />Add FAQ</Button>}</div>
                {f.faqs.length === 0 ? <p className="text-sm text-mist">No FAQs — the FAQ section is hidden on this product.</p> : (
                  <div className="space-y-3">
                    {f.faqs.map((q, i) => (
                      <div key={i} className="rounded-xl border border-line p-3">
                        <Input label={`Question ${i + 1}`} value={q.q} disabled={readOnly} onChange={(e) => set('faqs', f.faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} error={errors[`faqs.${i}`]} />
                        <Textarea className="mt-2" label="Answer" rows={2} value={q.a} disabled={readOnly} onChange={(e) => set('faqs', f.faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} />
                        {!readOnly && <button type="button" onClick={() => set('faqs', f.faqs.filter((_, j) => j !== i))} className="mt-2 text-xs font-semibold text-[#9B2C2C] underline">Remove</button>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card title="Combo contents"><div id="s-combo" className="-mt-14 pt-14" />
            <Checkbox label="This product is a combo / kit" description="Combos appear on the Combos page and list the products they contain. Price and stock are set on the combo itself." checked={f.is_combo} onChange={(v) => set('is_combo', v)} disabled={readOnly} />
            {f.is_combo && (
              <div className="mt-4">
                <ComboPicker value={f.combo_items} onChange={(v) => set('combo_items', v)} excludeId={pid} readOnly={readOnly} />
                {errors.combo_items && <p className="mt-2 text-[13px] text-[#9B2C2C]" role="alert">{errors.combo_items}</p>}
                {comboTotal > 0 && comboPrice > 0 && (
                  <p className={cx('mt-3 rounded-xl px-4 py-3 text-sm', comboPrice < comboTotal ? 'bg-okgreen-wash text-okgreen' : 'bg-[#FBEFD5] text-[#7A5410]')}>
                    {comboPrice < comboTotal ? <>Customers save <strong>{money(comboTotal - comboPrice)}</strong> ({Math.round((1 - comboPrice / comboTotal) * 100)}%) compared with buying separately.</> : 'The combo price is not lower than buying the products separately.'}
                    {' '}Tip: set the regular price to {money(comboTotal)} and the sale price to the combo price to show the saving as “% off”.
                  </p>
                )}
              </div>
            )}
          </Card>

          <Card title="Images"><div id="s-media" className="-mt-14 pt-14" />
            <ImageListEditor images={f.images} onChange={(v) => set('images', v)} />
            {errors.images && <p className="mt-2 text-[13px] text-[#9B2C2C]" role="alert">{errors.images}</p>}
          </Card>

          <Card title="Pricing"><div id="s-pricing" className="-mt-14 pt-14" />
            {f.variants.length > 0 && <p className="mb-4 rounded-xl bg-sage-wash px-4 py-3 text-sm text-forest">This product has sizes — set prices per size below. The storefront shows “From” the cheapest active size.</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Regular price (₹)" inputMode="decimal" {...inp('regular_price')} disabled={readOnly || f.variants.length > 0} />
              <Input label="Sale price (₹)" optional inputMode="decimal" {...inp('sale_price')} disabled={readOnly || f.variants.length > 0} hint={f.sale_price && Number(f.regular_price) > Number(f.sale_price) ? `${Math.round((1 - Number(f.sale_price) / Number(f.regular_price)) * 100)}% off` : 'Leave empty for no sale'} />
              <Input label="Sale starts" optional type="datetime-local" {...inp('sale_starts_at')} />
              <Input label="Sale ends" optional type="datetime-local" {...inp('sale_ends_at')} />
            </div>
            {store?.settings.tax.enabled && <p className="mt-3 text-xs text-mist">Prices are {store.settings.tax.inclusive ? 'inclusive' : 'exclusive'} of {store.settings.tax.label} ({store.settings.tax.rate_percent}%).</p>}
          </Card>

          <Card title="Inventory & sizes"><div id="s-inventory" className="-mt-14 pt-14" />
            <div className="grid gap-4 sm:grid-cols-2">
              {f.variants.length === 0 && (isNew
                ? <Input label="Initial stock" inputMode="numeric" {...inp('stock_quantity')} hint="Recorded as an inventory movement." />
                : <div><p className="mb-1.5 text-[13px] font-semibold text-forest">Stock on hand</p><p className="text-2xl font-semibold text-forest">{p?.stock_quantity}</p><Link to={`/admin/inventory?q=${encodeURIComponent(f.sku)}`} className="text-sm font-semibold text-moss underline">Adjust in Inventory</Link><p className="mt-1 text-xs text-mist">Stock changes are made through audited adjustments.</p></div>)}
              <Input label="Low-stock threshold" optional inputMode="numeric" {...inp('low_stock_threshold')} placeholder="Store default" hint="Shows “Only a few left” and flags low stock in the dashboard." />
            </div>
            <div className="mt-6">
              <div className="mb-3 flex items-center justify-between"><p className="text-[13px] font-semibold text-forest">Sizes / variants</p>{!readOnly && <Button type="button" size="sm" variant="secondary" onClick={() => set('variants', [...f.variants, { name: '', sku: `${f.sku}-`, regular_price: f.regular_price, sale_price: '', stock_quantity: '0', is_active: true }])} disabled={!isNew && !p?.has_variants && (p?.stock_quantity || 0) > 0}><Icon name="plus" className="h-4 w-4" />Add size</Button>}</div>
              {!isNew && !p?.has_variants && (p?.stock_quantity || 0) > 0 && <p className="mb-3 text-xs text-mist">To add sizes, first set this product’s stock to 0 in Inventory.</p>}
              {errors.variants && <p className="mb-2 text-[13px] text-[#9B2C2C]">{errors.variants}</p>}
              {f.variants.length === 0 ? <p className="text-sm text-mist">No sizes — this product is sold as a single item.</p> : (
                <div className="space-y-3">
                  {f.variants.map((v, i) => (
                    <div key={v.id ?? `n${i}`} className={cx('grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1fr_1fr_110px_110px_100px_auto]', !v.is_active && 'opacity-60')}>
                      <Input label="Size" value={v.name} onChange={(e) => setVariant(i, { name: e.target.value })} error={errors[`variants.${i}.name`]} placeholder="30 ml" disabled={readOnly} />
                      <Input label="SKU" value={v.sku} onChange={(e) => setVariant(i, { sku: e.target.value.toUpperCase() })} error={errors[`variants.${i}.sku`]} disabled={readOnly} />
                      <Input label="Price ₹" value={v.regular_price} onChange={(e) => setVariant(i, { regular_price: e.target.value })} error={errors[`variants.${i}.regular_price`]} disabled={readOnly} />
                      <Input label="Sale ₹" value={v.sale_price} onChange={(e) => setVariant(i, { sale_price: e.target.value })} error={errors[`variants.${i}.sale_price`]} disabled={readOnly} />
                      {v.id ? <div><p className="mb-1.5 text-[13px] font-semibold text-forest">Stock</p><p className="pt-2.5 text-sm tabular-nums">{v.existingStock}</p></div> : <Input label="Stock" value={v.stock_quantity} onChange={(e) => setVariant(i, { stock_quantity: e.target.value.replace(/\D/g, '') })} disabled={readOnly} />}
                      <div className="flex items-end gap-2 pb-1">
                        <Checkbox label="Active" checked={v.is_active} onChange={(c) => setVariant(i, { is_active: c })} disabled={readOnly} />
                        {!readOnly && <button type="button" onClick={() => set('variants', f.variants.filter((_, j) => j !== i))} className="grid h-9 w-9 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label="Remove size"><Icon name="trash" className="h-4 w-4" /></button>}
                      </div>
                    </div>
                  ))}
                  <p className="text-xs text-mist">Sizes that appear in past orders are deactivated rather than deleted.</p>
                </div>
              )}
            </div>
          </Card>

          <Card title="Attributes"><div id="s-attributes" className="-mt-14 pt-14" />
            <div className="space-y-6">
              {ATTR_GROUPS.filter((g) => g.type !== (f.care_category === 'haircare' ? 'skin_type' : 'hair_type')).map((g) => (
                <fieldset key={g.type}>
                  <legend className="text-[13px] font-semibold text-forest">{g.label}</legend>
                  <p className="mb-3 text-xs text-mist">{g.help}</p>
                  <div className="flex flex-wrap gap-2">
                    {options.filter((o) => o.type === g.type).map((o) => {
                      const on = f.attribute_option_ids.includes(o.id);
                      return <button key={o.id} type="button" disabled={readOnly} aria-pressed={on} onClick={() => set('attribute_option_ids', on ? f.attribute_option_ids.filter((x) => x !== o.id) : [...f.attribute_option_ids, o.id])} className={cx('rounded-full border px-3 py-1.5 text-sm transition', on ? 'border-forest bg-forest text-ivory' : 'border-line text-forest hover:border-forest')}>{o.label}</button>;
                    })}
                  </div>
                  {!readOnly && (
                    <div className="mt-3 flex max-w-sm gap-2">
                      <input value={newAttr[g.type] || ''} onChange={(e) => setNewAttr((x) => ({ ...x, [g.type]: e.target.value }))} placeholder={`New ${g.label.toLowerCase().replace(/s$/, '')}`} aria-label={`New ${g.label}`} className="h-9 flex-1 rounded-lg border border-line px-3 text-sm focus:border-forest focus:outline-none" />
                      <Button type="button" size="sm" variant="ghost" onClick={() => addAttr(g.type)}>Add</Button>
                    </div>
                  )}
                </fieldset>
              ))}
            </div>
          </Card>

          <Card title="Ingredients, usage & routine"><div id="s-details" className="-mt-14 pt-14" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Textarea className="sm:col-span-2" label="Ingredients (INCI)" optional {...inp('ingredients')} rows={4} />
              <Textarea className="sm:col-span-2" label="How to use" optional {...inp('usage_instructions')} rows={3} hint="Only enter instructions you have verified. The storefront never invents usage guidance." />
              <Select label="Routine step" optional {...inp('routine_step')} hint="Leave empty to exclude from the Routine Builder.">
                <option value="">Not part of a routine</option>{steps.map((s) => <option key={s.step} value={s.step}>{s.label}</option>)}
              </Select>
              <Select label="Time of day" optional {...inp('routine_time')} hint="Morning/evening grouping only appears when every routine product has this set.">
                <option value="">Not specified</option><option value="am">Morning</option><option value="pm">Evening</option><option value="both">Morning & evening</option>
              </Select>
            </div>
          </Card>

          <Card title="Merchandising"><div id="s-merch" className="-mt-14 pt-14" />
            <div className="mb-6 flex flex-wrap gap-6">
              <Checkbox label="Featured" description="Featured collections & sorting" checked={f.is_featured} onChange={(v) => set('is_featured', v)} disabled={readOnly} />
              <Checkbox label="Bestseller" description="Bestseller collection & badge" checked={f.is_bestseller} onChange={(v) => set('is_bestseller', v)} disabled={readOnly} />
              <Checkbox label="New arrival" description="New arrivals collection & badge" checked={f.is_new_arrival} onChange={(v) => set('is_new_arrival', v)} disabled={readOnly} />
            </div>
            <RelatedPicker value={f.related} onChange={(v) => set('related', v)} excludeId={pid} />
          </Card>

          <Card title="SEO"><div id="s-seo" className="-mt-14 pt-14" />
            <div className="grid gap-4">
              <Input label="SEO title" optional {...inp('seo_title')} maxLength={70} placeholder={`${f.name} — ${store?.settings.store.name || 'Qirevane'}`} hint={`${f.seo_title.length}/70 · defaults to the product name`} />
              <Textarea label="SEO description" optional {...inp('seo_description')} maxLength={170} placeholder={f.short_description} hint={`${f.seo_description.length}/170 · defaults to the short description`} />
              <Input label="Canonical URL" optional {...inp('canonical_url')} placeholder={`${window.location.origin}/products/${f.slug}`} hint="Leave empty to use this product’s own URL (recommended)." />
              <SingleImageField label="Open Graph image (optional — defaults to the main image)" value={f.og_image_url} onChange={(v) => set('og_image_url', v)} />
            </div>
            <div className="mt-6 rounded-xl border border-line p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-mist">Search preview</p>
              <p className="mt-2 truncate text-[13px] text-moss">{window.location.origin}/products/{f.slug}</p>
              <p className="truncate text-lg text-[#1a0dab]">{f.seo_title || `${f.name || 'Product name'} — ${store?.settings.store.name || 'Qirevane'}`}</p>
              <p className="line-clamp-2 text-sm text-mist">{f.seo_description || f.short_description || 'Description'}</p>
            </div>
            <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold text-forest">Structured data (generated from product data)</summary><pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-ivory p-3 text-[11px]">{JSON.stringify(jsonLd, null, 2)}</pre></details>
          </Card>
        </form>

        <aside className="space-y-4">
          <Card title="Status" className="xl:sticky xl:top-24">
            <Select aria-label="Status" value={f.status} onChange={(e) => set('status', e.target.value as F['status'])} disabled={readOnly}>
              <option value="draft">Draft — hidden</option><option value="published">Published — live</option><option value="archived">Archived — hidden</option>
            </Select>
            <p className="mt-3 text-xs text-mist">{f.status === 'published' ? 'Visible in listings, search, recommendations and at its product URL.' : 'Not visible on the storefront or public APIs.'}</p>
            {!readOnly && <Button block className="mt-4" loading={saving} onClick={() => save()}>Save</Button>}
            {p && <dl className="mt-4 space-y-1 border-t border-line pt-4 text-xs text-mist"><div className="flex justify-between"><dt>Price shown</dt><dd>{money(Math.round(Number(f.sale_price || f.regular_price) * 100))}</dd></div>{p.published_at && <div className="flex justify-between"><dt>First published</dt><dd>{dateTime(p.published_at)}</dd></div>}</dl>}
          </Card>
          {Object.values(errors).some(Boolean) && <Card><p className="mb-2 text-sm font-semibold text-[#9B2C2C]">Fix before saving</p><ul className="space-y-1 text-[13px] text-[#9B2C2C]">{Object.entries(errors).filter(([, v]) => v).map(([k, v]) => <li key={k}><Badge tone="danger">{k}</Badge> {v}</li>)}</ul></Card>}
        </aside>
      </div>
    </div>
  );
}
