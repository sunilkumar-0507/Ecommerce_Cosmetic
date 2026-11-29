import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminApi, type AdminBanner, type AdminIngredient, type AdminPost, type Enquiry, type SalesReport } from '../api';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError } from '../../api/client';
import { Badge, Button, Checkbox, ConfirmDialog, ErrorState, Input, Modal, Pagination, Select, Skeleton, Textarea } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { Card, FilterSelect, PageHeader, SingleImageField, StatCard, Table, Td, Th, fromInputDate, toInputDate } from '../components/kit';
import { BannerSlide } from '../../components/layout/Sections';
import { cx, date, dateTime, money, slugify } from '../../lib/format';

const errorFields = (e: unknown) => (e instanceof ApiError ? e.fields : {});

// ======================= Offer banners =======================
const PLACEMENTS: Record<AdminBanner['placement'], { label: string; help: string }> = {
  home_hero: { label: 'Homepage slider', help: 'Large rotating banners at the top of the homepage (1600×600 recommended, plus an 800×900 mobile image).' },
  home_mid: { label: 'Homepage mid banners', help: 'Two side-by-side promo banners after the second product row (1600×420).' },
  offers: { label: 'Offers page', help: 'Banners at the top of the Offers page.' },
};
type BannerF = Omit<AdminBanner, 'id' | 'updated_at' | 'starts_at' | 'ends_at'> & { id?: number; starts_at: string; ends_at: string };
const BLANK_BANNER: BannerF = { placement: 'home_hero', eyebrow: '', title: '', subtitle: '', cta_label: 'Shop now', href: '/offers', image_url: '', mobile_image_url: '', theme: 'light', sort_order: 0, is_active: true, starts_at: '', ends_at: '' };

export function Banners() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => adminApi.banners(), []);
  const [edit, setEdit] = useState<BannerF | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<AdminBanner | null>(null);

  const open = (b?: AdminBanner) => { setErrors({}); setEdit(b ? { ...b, starts_at: toInputDate(b.starts_at), ends_at: toInputDate(b.ends_at) } : { ...BLANK_BANNER }); };
  const save = async () => {
    if (!edit) return;
    setSaving(true);
    const body = { ...edit, id: undefined, starts_at: fromInputDate(edit.starts_at), ends_at: fromInputDate(edit.ends_at), sort_order: Number(edit.sort_order) || 0 };
    try {
      if (edit.id) await adminApi.updateBanner(edit.id, body); else await adminApi.createBanner(body);
      toast('Banner saved — live on the storefront');
      setEdit(null); reload();
    } catch (e) { setErrors(errorFields(e)); toast((e as Error).message, 'error'); } finally { setSaving(false); }
  };
  const toggle = async (b: AdminBanner) => {
    try { await adminApi.updateBanner(b.id, { ...b, is_active: !b.is_active }); reload(); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const set = <K extends keyof BannerF>(k: K, v: BannerF[K]) => setEdit((x) => (x ? { ...x, [k]: v } : x));

  return (
    <div>
      <PageHeader title="Offer banners" crumbs={[{ label: 'Offer banners' }]} subtitle="Homepage slider, promo banners and Offers-page banners. Changes go live immediately."
        actions={<Button size="sm" onClick={() => open()}><Icon name="plus" className="h-4 w-4" />Add banner</Button>} />
      {error ? <ErrorState error={error} onRetry={reload} /> : loading ? <Skeleton className="h-64 rounded-2xl" /> : (
        <div className="space-y-8">
          {(Object.keys(PLACEMENTS) as AdminBanner['placement'][]).map((pl) => {
            const items = (data?.items || []).filter((b) => b.placement === pl);
            return (
              <section key={pl}>
                <div className="mb-3"><h2 className="text-[17px] font-semibold text-forest">{PLACEMENTS[pl].label}</h2><p className="text-xs text-mist">{PLACEMENTS[pl].help}</p></div>
                {items.length === 0 ? <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm text-mist">No banners here yet.</p> : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {items.map((b) => (
                      <div key={b.id} className={cx('overflow-hidden rounded-2xl border border-line bg-white', !b.is_active && 'opacity-60')}>
                        <div className="pointer-events-none origin-top-left scale-100"><BannerSlide b={{ ...b }} tall={false} /></div>
                        <div className="flex flex-wrap items-center gap-2 p-3 text-sm">
                          <Badge tone={b.is_active ? 'success' : 'neutral'}>{b.is_active ? 'Active' : 'Hidden'}</Badge>
                          <span className="text-mist">Order {b.sort_order}{b.ends_at ? ` · ends ${date(b.ends_at)}` : ''} · links to {b.href || '—'}</span>
                          <div className="ml-auto flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => toggle(b)}>{b.is_active ? 'Hide' : 'Show'}</Button>
                            <Button size="sm" variant="secondary" onClick={() => open(b)}><Icon name="edit" className="h-4 w-4" />Edit</Button>
                            <button onClick={() => setDel(b)} className="grid h-9 w-9 place-items-center rounded-full text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label={`Delete banner ${b.title}`}><Icon name="trash" className="h-4 w-4" /></button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit banner' : 'Add banner'} size="lg"
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save banner</Button></>}>
        {edit && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-line"><BannerSlide b={{ id: 0, ...edit }} tall={edit.placement === 'home_hero'} /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Placement" value={edit.placement} onChange={(e) => set('placement', e.target.value as BannerF['placement'])}>
                {Object.entries(PLACEMENTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </Select>
              <Select label="Text colour" value={edit.theme} onChange={(e) => set('theme', e.target.value as BannerF['theme'])}><option value="light">Dark text (for light images)</option><option value="dark">White text (for dark images)</option></Select>
              <Input label="Small label" optional value={edit.eyebrow} onChange={(e) => set('eyebrow', e.target.value)} placeholder="e.g. Mega savings week" maxLength={60} />
              <Input label="Headline" value={edit.title} onChange={(e) => set('title', e.target.value)} error={errors.title} placeholder="e.g. Up to 50% Off" maxLength={120} />
              <Textarea className="sm:col-span-2" label="Sub-text" optional rows={2} value={edit.subtitle} onChange={(e) => set('subtitle', e.target.value)} maxLength={240} />
              <Input label="Button label" optional value={edit.cta_label} onChange={(e) => set('cta_label', e.target.value)} maxLength={40} />
              <Input label="Link" value={edit.href} onChange={(e) => set('href', e.target.value)} error={errors.href} placeholder="/offers or /products/…" hint="Where the banner goes when clicked." />
              <SingleImageField label="Desktop image" value={edit.image_url} onChange={(v) => set('image_url', v)} />
              <SingleImageField label="Mobile image (optional)" value={edit.mobile_image_url} onChange={(v) => set('mobile_image_url', v)} />
              <Input label="Show from" optional type="datetime-local" value={edit.starts_at} onChange={(e) => set('starts_at', e.target.value)} />
              <Input label="Show until" optional type="datetime-local" value={edit.ends_at} onChange={(e) => set('ends_at', e.target.value)} error={errors.ends_at} hint="Leave empty to run until hidden." />
              <Input label="Order" inputMode="numeric" value={String(edit.sort_order)} onChange={(e) => set('sort_order', Number(e.target.value.replace(/\D/g, '')) || 0)} hint="Lower numbers show first." />
              <div className="flex items-end pb-2"><Checkbox label="Active" checked={edit.is_active} onChange={(v) => set('is_active', v)} /></div>
            </div>
            <p className="text-xs text-mist">Tip: if your image already contains the offer text, leave the headline, sub-text and button empty.</p>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!del} title="Delete banner?" tone="danger" confirmLabel="Delete" body={<>“{del?.title || 'Untitled'}” will be removed from the storefront.</>} onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await adminApi.deleteBanner(del.id); toast('Banner deleted'); reload(); } catch (e) { toast((e as Error).message, 'error'); } setDel(null); }} />
    </div>
  );
}

// ======================= Ingredients =======================
type IngF = { id?: number; name: string; slug: string; description: string; image_url: string; sort_order: number; is_visible: boolean };

export function Ingredients() {
  const toast = useToast();
  const { can } = useAuth();
  const { data, loading, error, reload } = useAsync(() => adminApi.ingredients(), []);
  const [edit, setEdit] = useState<IngF | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<AdminIngredient | null>(null);
  const write = can('products.write');

  const save = async () => {
    if (!edit) return;
    setSaving(true);
    try {
      const body = { ...edit, id: undefined, slug: edit.slug || slugify(edit.name) };
      if (edit.id) await adminApi.updateIngredient(edit.id, body); else await adminApi.createIngredient(body);
      toast('Ingredient saved'); setEdit(null); reload();
    } catch (e) { setErrors(errorFields(e)); toast((e as Error).message, 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <PageHeader title="Ingredients" crumbs={[{ label: 'Ingredients' }]} subtitle="Key ingredients power the Ingredient menu, ingredient pages and the “Key Ingredients” tab on products. Link them to products from the product form."
        actions={write && <Button size="sm" onClick={() => { setErrors({}); setEdit({ name: '', slug: '', description: '', image_url: '', sort_order: (data?.items.length || 0), is_visible: true }); }}><Icon name="plus" className="h-4 w-4" />Add ingredient</Button>} />
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={5} loading={loading} empty={!loading && !data?.items.length ? 'No ingredients yet.' : null} head={<tr><Th>Ingredient</Th><Th>Products</Th><Th>Visible</Th><Th>Order</Th><Th className="text-right">Actions</Th></tr>}>
          {data?.items.map((i) => (
            <tr key={i.id}>
              <Td><div className="flex items-center gap-3">{i.image_url ? <img src={i.image_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span className="h-10 w-10 rounded-full bg-ivory-deep" />}<span><span className="block font-semibold text-forest">{i.name}</span><span className="text-xs text-mist">/ingredients/{i.slug}</span></span></div></Td>
              <Td>{i.product_count}</Td>
              <Td>{i.is_visible ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>}</Td>
              <Td>{i.sort_order}</Td>
              <Td className="text-right">
                <div className="flex justify-end gap-1">
                  <a href={`/ingredients/${i.slug}`} target="_blank" rel="noopener" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory-deep" aria-label={`View ${i.name}`}><Icon name="eye" className="h-4 w-4" /></a>
                  {write && <button onClick={() => { setErrors({}); setEdit({ id: i.id, name: i.name, slug: i.slug, description: i.description || '', image_url: i.image_url || '', sort_order: i.sort_order, is_visible: i.is_visible }); }} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory-deep" aria-label={`Edit ${i.name}`}><Icon name="edit" className="h-4 w-4" /></button>}
                  {write && <button onClick={() => setDel(i)} className="grid h-8 w-8 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label={`Delete ${i.name}`}><Icon name="trash" className="h-4 w-4" /></button>}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit ingredient' : 'Add ingredient'}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save</Button></>}>
        {edit && (
          <div className="space-y-4">
            <Input label="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={errors.name} />
            <Input label="URL slug" optional value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value.toLowerCase() })} error={errors.slug} placeholder={slugify(edit.name)} />
            <Textarea label="What it does" rows={4} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={2000} />
            <SingleImageField label="Image" value={edit.image_url} onChange={(v) => setEdit({ ...edit, image_url: v })} />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Order" inputMode="numeric" value={String(edit.sort_order)} onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
              <div className="flex items-end pb-2"><Checkbox label="Visible on storefront" checked={edit.is_visible} onChange={(v) => setEdit({ ...edit, is_visible: v })} /></div>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!del} title="Delete ingredient?" tone="danger" confirmLabel="Delete" body={<>“{del?.name}” will be removed from {del?.product_count} product(s).</>} onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await adminApi.deleteIngredient(del.id); toast('Ingredient deleted'); reload(); } catch (e) { toast((e as Error).message, 'error'); } setDel(null); }} />
    </div>
  );
}

// ======================= Blog =======================
type PostF = { id?: number; title: string; slug: string; excerpt: string; body_html: string; cover_image_url: string; author_name: string; status: 'draft' | 'published'; published_at: string };

export function Blog() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => adminApi.posts(), []);
  const [edit, setEdit] = useState<PostF | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<AdminPost | null>(null);

  const openPost = async (p?: AdminPost) => {
    setErrors({});
    if (!p) { setEdit({ title: '', slug: '', excerpt: '', body_html: '', cover_image_url: '', author_name: '', status: 'draft', published_at: '' }); return; }
    try {
      const full = await adminApi.post(p.id);
      setEdit({ id: full.id, title: full.title, slug: full.slug, excerpt: full.excerpt, body_html: full.body_html || '', cover_image_url: full.cover_image_url, author_name: full.author_name, status: full.status, published_at: toInputDate(full.published_at) });
    } catch (e) { toast((e as Error).message, 'error'); }
  };
  const save = async () => {
    if (!edit) return;
    setSaving(true);
    try {
      const body = { ...edit, id: undefined, published_at: fromInputDate(edit.published_at) };
      if (edit.id) await adminApi.updatePost(edit.id, body); else await adminApi.createPost(body);
      toast(edit.status === 'published' ? 'Post published' : 'Draft saved'); setEdit(null); reload();
    } catch (e) { setErrors(errorFields(e)); toast((e as Error).message, 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <PageHeader title="Blog" crumbs={[{ label: 'Blog' }]} subtitle="Articles shown on /blog." actions={<Button size="sm" onClick={() => openPost()}><Icon name="plus" className="h-4 w-4" />New post</Button>} />
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={4} loading={loading} empty={!loading && !data?.items.length ? 'No posts yet.' : null} head={<tr><Th>Post</Th><Th>Status</Th><Th>Published</Th><Th className="text-right">Actions</Th></tr>}>
          {data?.items.map((p) => (
            <tr key={p.id}>
              <Td><div className="flex items-center gap-3">{p.cover_image_url ? <img src={p.cover_image_url} alt="" className="h-10 w-16 rounded-md object-cover" /> : <span className="h-10 w-16 rounded-md bg-ivory-deep" />}<span className="min-w-0"><span className="block truncate font-semibold text-forest">{p.title}</span><span className="text-xs text-mist">/blog/{p.slug}</span></span></div></Td>
              <Td><Badge tone={p.status === 'published' ? 'success' : 'neutral'}>{p.status}</Badge></Td>
              <Td className="text-mist">{p.published_at ? date(p.published_at) : '—'}</Td>
              <Td className="text-right"><div className="flex justify-end gap-1">
                {p.status === 'published' && <a href={`/blog/${p.slug}`} target="_blank" rel="noopener" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory-deep" aria-label={`View ${p.title}`}><Icon name="eye" className="h-4 w-4" /></a>}
                <button onClick={() => openPost(p)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory-deep" aria-label={`Edit ${p.title}`}><Icon name="edit" className="h-4 w-4" /></button>
                <button onClick={() => setDel(p)} className="grid h-8 w-8 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label={`Delete ${p.title}`}><Icon name="trash" className="h-4 w-4" /></button>
              </div></Td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit post' : 'New post'} size="lg"
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={saving} onClick={save}>{edit?.status === 'published' ? 'Save & publish' : 'Save draft'}</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input className="sm:col-span-2" label="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} error={errors.title} />
            <Input label="URL slug" optional value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value.toLowerCase() })} error={errors.slug} placeholder={slugify(edit.title)} />
            <Input label="Author" optional value={edit.author_name} onChange={(e) => setEdit({ ...edit, author_name: e.target.value })} />
            <Textarea className="sm:col-span-2" label="Excerpt" rows={2} value={edit.excerpt} onChange={(e) => setEdit({ ...edit, excerpt: e.target.value })} maxLength={400} hint="Shown on the blog listing." />
            <Textarea className="sm:col-span-2" label="Body" rows={12} value={edit.body_html} onChange={(e) => setEdit({ ...edit, body_html: e.target.value })} hint="Basic HTML: <p>, <h2>, <h3>, <ul>/<li>, <strong>, <em>, links. Anything else is removed on save." />
            <div className="sm:col-span-2"><SingleImageField label="Cover image" value={edit.cover_image_url} onChange={(v) => setEdit({ ...edit, cover_image_url: v })} /></div>
            <Select label="Status" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as PostF['status'] })}><option value="draft">Draft — hidden</option><option value="published">Published</option></Select>
            <Input label="Publish date" optional type="datetime-local" value={edit.published_at} onChange={(e) => setEdit({ ...edit, published_at: e.target.value })} hint="Defaults to now when published." />
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!del} title="Delete post?" tone="danger" confirmLabel="Delete" body={<>“{del?.title}” will be permanently deleted.</>} onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await adminApi.deletePost(del.id); toast('Post deleted'); reload(); } catch (e) { toast((e as Error).message, 'error'); } setDel(null); }} />
    </div>
  );
}

// ======================= Enquiries =======================
const ENQ_TONE = { new: 'info', in_progress: 'warn', resolved: 'success' } as const;

export function Enquiries() {
  const toast = useToast();
  const { can } = useAuth();
  const [sp, setSp] = useSearchParams();
  const q = { type: sp.get('type') || undefined, status: sp.get('status') || undefined, page: Number(sp.get('page') || 1) };
  const { data, loading, error, reload } = useAsync(() => adminApi.enquiries(q), [sp.toString()]);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };
  const setStatus = async (e: Enquiry, status: Enquiry['status']) => { try { await adminApi.setEnquiryStatus(e.id, status); toast('Status updated'); reload(); } catch (err) { toast((err as Error).message, 'error'); } };

  return (
    <div>
      <PageHeader title="Enquiries" crumbs={[{ label: 'Enquiries' }]} subtitle="Messages from the Contact Us and Become a Distributor forms." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterSelect label="Type" value={q.type || ''} onChange={(v) => set('type', v)} options={[{ value: '', label: 'All types' }, { value: 'contact', label: 'Contact us' }, { value: 'distributor', label: 'Distributor' }]} />
        <FilterSelect label="Status" value={q.status || ''} onChange={(v) => set('status', v)} options={[{ value: '', label: 'Any status' }, { value: 'new', label: `New (${data?.counts.new || 0})` }, { value: 'in_progress', label: `In progress (${data?.counts.in_progress || 0})` }, { value: 'resolved', label: `Resolved (${data?.counts.resolved || 0})` }]} />
      </div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading ? <Skeleton className="h-64 rounded-2xl" /> : !data?.items.length ? <p className="rounded-2xl border border-dashed border-line bg-white p-10 text-center text-sm text-mist">No enquiries match.</p> : (
        <ul className="space-y-3">
          {data.items.map((e) => (
            <li key={e.id} className="rounded-2xl border border-line bg-white p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={e.type === 'distributor' ? 'clay' : 'neutral'}>{e.type === 'distributor' ? 'Distributor' : 'Contact'}</Badge>
                <Badge tone={ENQ_TONE[e.status]}>{e.status.replace('_', ' ')}</Badge>
                <p className="font-semibold text-forest">{e.subject || (e.type === 'distributor' ? 'Distributor enquiry' : 'Message')}</p>
                <span className="ml-auto text-xs text-mist">{dateTime(e.created_at)}</span>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-charcoal/85">{e.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-mist">
                <span className="font-semibold text-forest">{e.name}</span>
                <a href={`mailto:${e.email}`} className="underline hover:text-pink">{e.email}</a>
                {e.phone && <a href={`tel:${e.phone}`} className="hover:text-pink">{e.phone}</a>}
                {e.city && <span>{e.city}</span>}
                {can('customers.write') && (
                  <select aria-label="Change status" value={e.status} onChange={(ev) => setStatus(e, ev.target.value as Enquiry['status'])} className="ml-auto h-9 rounded-lg border border-line px-2 text-sm text-forest">
                    <option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option>
                  </select>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && <div className="mt-6"><Pagination page={data.page} pages={data.pages} onPage={(n) => set('page', String(n))} /></div>}
    </div>
  );
}

// ======================= Sales report =======================
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const RANGES = [{ l: 'Last 7 days', d: 6 }, { l: 'Last 30 days', d: 29 }, { l: 'Last 90 days', d: 89 }, { l: 'This year', d: -1 }];

function Bars({ rows, value, label, format = money }: { rows: object[]; value: string; label: string; format?: (n: number) => string }) {
  const recs = rows as Record<string, unknown>[];
  const max = Math.max(1, ...recs.map((r) => Number(r[value]) || 0));
  if (!rows.length) return <p className="py-6 text-center text-sm text-mist">No sales in this period.</p>;
  return (
    <ul className="space-y-3">
      {recs.map((r, i) => (
        <li key={String(r[label]) + i}>
          <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate text-forest">{String(r[label])}</span><span className="shrink-0 font-semibold tabular-nums text-forest">{format(Number(r[value]))}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-ivory-deep"><div className="h-full rounded-full bg-pink" style={{ width: `${(Number(r[value]) / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

function SalesChart({ data, from, to }: { data: SalesReport['daily']; from: string; to: string }) {
  const days: string[] = [];
  for (let d = new Date(`${from}T00:00:00`); iso(d) <= to && days.length < 400; d.setDate(d.getDate() + 1)) days.push(iso(d));
  const map = new Map(data.map((d) => [String(d.day).slice(0, 10), d]));
  const rows = days.map((d) => ({ day: d, orders: map.get(d)?.orders || 0, net: map.get(d)?.net || 0 }));
  const max = Math.max(1, ...rows.map((r) => r.net));
  return (
    <div>
      <div className="flex h-48 items-end gap-[2px]" role="img" aria-label="Net sales per day">
        {rows.map((r) => (
          <div key={r.day} className="group relative flex h-full flex-1 flex-col justify-end">
            <div className="rounded-t-sm bg-pink/80 transition group-hover:bg-forest" style={{ height: `${Math.max(r.net ? 3 : 0.5, (r.net / max) * 100)}%`, opacity: r.net ? 1 : 0.3 }} />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-forest px-2 py-1 text-[11px] text-white group-hover:block">{date(r.day, { day: 'numeric', month: 'short' })}: {money(r.net)} · {r.orders} order{r.orders === 1 ? '' : 's'}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-mist"><span>{date(from, { day: 'numeric', month: 'short' })}</span><span>{date(to, { day: 'numeric', month: 'short' })}</span></div>
    </div>
  );
}

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function SalesReportPage() {
  const [range, setRange] = useState({ from: daysAgo(29), to: iso(new Date()) });
  const { data, loading, error, reload } = useAsync(() => adminApi.salesReport(range), [range.from, range.to]);
  const preset = (d: number) => setRange({ from: d < 0 ? `${new Date().getFullYear()}-01-01` : daysAgo(d), to: iso(new Date()) });
  const s = data?.summary;
  const exportCsv = () => {
    if (!data) return;
    downloadCsv(`sales-${data.range.from}-to-${data.range.to}.csv`, [
      ['Sales report', `${data.range.from} to ${data.range.to}`], [],
      ['Metric', 'Value'], ['Orders', s!.orders], ['Gross sales (₹)', s!.gross / 100], ['Discounts (₹)', s!.discounts / 100], ['Net sales (₹)', s!.net / 100], ['Collected (₹)', s!.collected / 100], ['Units sold', s!.units], ['Average order value (₹)', s!.aov / 100], [],
      ['Date', 'Orders', 'Net sales (₹)'], ...data.daily.map((d) => [String(d.day).slice(0, 10), d.orders, d.net / 100]), [],
      ['Product', 'Combo', 'Units', 'Orders', 'Revenue (₹)'], ...data.top_products.map((p) => [p.product_name, p.is_combo ? 'Yes' : 'No', p.units, p.orders, p.revenue / 100]),
    ]);
  };

  return (
    <div>
      <PageHeader title="Sales report" crumbs={[{ label: 'Sales report' }]} subtitle="Orders, revenue and best-selling products for any period. Cancelled orders are excluded from sales."
        actions={<Button size="sm" variant="secondary" onClick={exportCsv} disabled={!data}><Icon name="upload" className="h-4 w-4 rotate-180" />Export CSV</Button>} />
      <div className="mb-6 flex flex-wrap items-end gap-2">
        {RANGES.map((r) => <button key={r.l} onClick={() => preset(r.d)} className="h-10 rounded-xl border border-line bg-white px-4 text-sm font-medium text-forest hover:border-pink">{r.l}</button>)}
        <label className="ml-2 text-xs text-mist">From<input type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} className="ml-2 h-10 rounded-xl border border-line px-3 text-sm text-forest" /></label>
        <label className="text-xs text-mist">To<input type="date" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} className="ml-2 h-10 rounded-xl border border-line px-3 text-sm text-forest" /></label>
      </div>

      {error ? <ErrorState error={error} onRetry={reload} /> : loading || !data || !s ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Net sales" value={money(s.net)} hint={`Gross ${money(s.gross)} − discounts ${money(s.discounts)}`} icon="percent" />
            <StatCard label="Orders" value={s.orders} hint={`${s.cancelled_orders} cancelled (${money(s.cancelled_value)})`} icon="box" to="/admin/orders" />
            <StatCard label="Average order value" value={money(s.aov)} hint={`${s.units} units sold`} icon="tag" />
            <StatCard label="Payments collected" value={money(s.collected)} hint={`${s.paid_orders} paid orders · ${s.customers} customers`} icon="cash" tone="good" />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.7fr_1fr]">
            <Card title="Net sales by day"><SalesChart data={data.daily} from={data.range.from} to={data.range.to} /></Card>
            <Card title="Combos vs single products"><Bars rows={data.by_kind} value="revenue" label="name" /></Card>
          </div>

          <div className="mt-6">
            <Table colSpan={5} empty={data.top_products.length ? null : 'No sales in this period.'} head={<tr><Th>#</Th><Th>Top products</Th><Th className="text-right">Units</Th><Th className="text-right">Orders</Th><Th className="text-right">Revenue</Th></tr>}>
              {data.top_products.map((p, i) => (
                <tr key={`${p.product_id}-${i}`}>
                  <Td className="text-mist">{i + 1}</Td>
                  <Td>{p.product_id ? <Link to={`/admin/products/${p.product_id}`} className="font-semibold text-forest hover:underline">{p.product_name}</Link> : p.product_name}{p.is_combo && <Badge tone="clay" className="ml-2">Combo</Badge>}</Td>
                  <Td className="text-right tabular-nums">{p.units}</Td><Td className="text-right tabular-nums">{p.orders}</Td><Td className="text-right font-semibold tabular-nums">{money(p.revenue)}</Td>
                </tr>
              ))}
            </Table>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <Card title="Revenue by category"><Bars rows={data.by_category} value="revenue" label="name" /></Card>
            <Card title="Payment methods"><Bars rows={data.by_payment} value="revenue" label="name" /></Card>
            <Card title="Top states"><Bars rows={data.by_state} value="revenue" label="name" /></Card>
            <Card title="Order status (all orders in period)"><Bars rows={data.by_status.map((r) => ({ ...r, name: r.name.charAt(0).toUpperCase() + r.name.slice(1) }))} value="orders" label="name" format={(n) => `${n}`} /></Card>
            <Card title="Coupon usage">
              {data.coupons.length === 0 ? <p className="py-6 text-center text-sm text-mist">No coupons used.</p> : (
                <ul className="space-y-2 text-sm">{data.coupons.map((c) => <li key={c.code} className="flex justify-between"><span className="font-mono font-semibold text-forest">{c.code}</span><span className="text-mist">{c.orders} orders · {money(c.discount)} off</span></li>)}</ul>
              )}
            </Card>
            <Card title="Tax & shipping">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-mist">Tax included in sales</dt><dd className="font-semibold text-forest">{money(s.tax)}</dd></div>
                <div className="flex justify-between"><dt className="text-mist">Shipping charged</dt><dd className="font-semibold text-forest">{money(s.shipping)}</dd></div>
                <div className="flex justify-between"><dt className="text-mist">Discounts given</dt><dd className="font-semibold text-forest">{money(s.discounts)}</dd></div>
              </dl>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
