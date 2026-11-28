import { useState } from 'react';
import { adminApi, type AdminCategory } from '../api';
import { ApiError } from '../../api/client';
import { useAsync } from '../../lib/useAsync';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Checkbox, ConfirmDialog, ErrorState, Input, Modal, Select, Textarea } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { PageHeader, SingleImageField, Table, Td, Th } from '../components/kit';
import { slugify } from '../../lib/format';

type Form = { id?: number; name: string; slug: string; parent_id: string; description: string; image_url: string; sort_order: string; is_visible: boolean; status: 'active' | 'archived'; seo_title: string; seo_description: string };
const BLANK: Form = { name: '', slug: '', parent_id: '', description: '', image_url: '', sort_order: '0', is_visible: true, status: 'active', seo_title: '', seo_description: '' };

export default function Categories() {
  const { can } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => adminApi.categories(), []);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<AdminCategory | null>(null);
  const [reassign, setReassign] = useState('');
  const items = data?.items || [];
  const editable = can('categories.write');

  const open = (c?: AdminCategory) => {
    setErrors({});
    setForm(c ? { id: c.id, name: c.name, slug: c.slug, parent_id: c.parent_id ? String(c.parent_id) : '', description: c.description || '', image_url: c.image_url || '', sort_order: String(c.sort_order), is_visible: !!c.is_visible, status: c.status, seo_title: c.seo_title || '', seo_description: c.seo_description || '' } : { ...BLANK });
  };
  const save = async () => {
    if (!form) return;
    if (form.name.trim().length < 2) { setErrors({ name: 'Enter a name' }); return; }
    setSaving(true);
    const body = { ...form, slug: form.slug || slugify(form.name), parent_id: form.parent_id ? Number(form.parent_id) : null, sort_order: Number(form.sort_order || 0) };
    delete (body as { id?: number }).id;
    try {
      if (form.id) await adminApi.updateCategory(form.id, body); else await adminApi.createCategory(body);
      toast('Category saved — navigation updates automatically'); setForm(null); reload();
    } catch (e) { const ae = e as ApiError; setErrors(ae.fields); toast(ae.message, 'error'); } finally { setSaving(false); }
  };
  const remove = async () => {
    if (!del) return;
    setSaving(true);
    try { await adminApi.deleteCategory(del.id, reassign ? Number(reassign) : undefined); toast('Category deleted'); setDel(null); setReassign(''); reload(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setSaving(false); }
  };
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => f && { ...f, [k]: e.target.value });

  return (
    <div>
      <PageHeader title="Categories" crumbs={[{ label: 'Categories' }]} subtitle="Visible, active categories appear in the storefront navigation." actions={editable && <Button size="sm" onClick={() => open()}><Icon name="plus" className="h-4 w-4" />Add category</Button>} />
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={6} loading={loading} empty={!loading && !items.length ? 'No categories yet.' : null} head={<tr><Th>Name</Th><Th>Slug</Th><Th>Products</Th><Th>Order</Th><Th>Visibility</Th><Th className="text-right">Actions</Th></tr>}>
          {items.map((c) => (
            <tr key={c.id} className="hover:bg-ivory/50">
              <Td><div className="flex items-center gap-3" style={{ paddingLeft: c.parent_id ? 24 : 0 }}>{c.parent_id && <span className="text-mist">↳</span>}{c.image_url && <img src={c.image_url} alt="" className="h-9 w-9 rounded-md object-cover" />}<span className="font-semibold text-forest">{c.name}</span></div></Td>
              <Td className="text-mist">/collections/{c.slug}</Td>
              <Td>{c.published_count} published{c.product_count !== c.published_count && <span className="text-mist"> / {c.product_count}</span>}</Td>
              <Td>{c.sort_order}</Td>
              <Td><div className="flex gap-1">{c.status === 'archived' ? <Badge>Archived</Badge> : c.is_visible ? <Badge tone="success">Visible</Badge> : <Badge tone="warn">Hidden</Badge>}</div></Td>
              <Td className="text-right">
                {editable && <div className="flex justify-end gap-1">
                  <button onClick={() => open(c)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory" aria-label={`Edit ${c.name}`}><Icon name="edit" className="h-4 w-4" /></button>
                  <button onClick={() => { setReassign(''); setDel(c); }} className="grid h-8 w-8 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label={`Delete ${c.name}`}><Icon name="trash" className="h-4 w-4" /></button>
                </div>}
              </Td>
            </tr>
          ))}
        </Table>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit category' : 'New category'} size="lg" footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save</Button></>}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: form.id ? form.slug : slugify(e.target.value) })} error={errors.name} />
            <Input label="Slug" value={form.slug} onChange={set('slug')} error={errors.slug} hint={`/collections/${form.slug || '…'}`} />
            <Select label="Parent category" optional value={form.parent_id} onChange={set('parent_id')} error={errors.parent_id}>
              <option value="">None (top level)</option>
              {items.filter((c) => c.id !== form.id && !c.parent_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Input label="Sort order" inputMode="numeric" value={form.sort_order} onChange={set('sort_order')} />
            <Textarea className="sm:col-span-2" label="Description" optional value={form.description} onChange={set('description')} />
            <div className="sm:col-span-2"><SingleImageField label="Image" value={form.image_url} onChange={(v) => setForm({ ...form, image_url: v })} /></div>
            <Checkbox label="Visible in navigation" checked={form.is_visible} onChange={(v) => setForm({ ...form, is_visible: v })} />
            <Select label="Status" value={form.status} onChange={set('status')} hint="Archiving requires no published products in this category."><option value="active">Active</option><option value="archived">Archived</option></Select>
            <Input label="SEO title" optional maxLength={70} value={form.seo_title} onChange={set('seo_title')} />
            <Input label="SEO description" optional maxLength={170} value={form.seo_description} onChange={set('seo_description')} />
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!del} title={`Delete “${del?.name}”?`} tone="danger" confirmLabel="Delete" loading={saving} onClose={() => setDel(null)} onConfirm={remove}
        body={del && (del.child_count ? 'This category has subcategories. Move or delete them first.' : del.product_count ? `It contains ${del.product_count} product(s). Choose where to move them before deleting.` : 'This empty category will be removed.')}>
        {del && del.product_count > 0 && !del.child_count && (
          <Select className="mt-4" label="Move products to" value={reassign} onChange={(e) => setReassign(e.target.value)}>
            <option value="">Choose a category…</option>{items.filter((c) => c.id !== del.id && c.status === 'active').map((c) => <option key={c.id} value={c.id}>{c.parent_name ? `${c.parent_name} › ` : ''}{c.name}</option>)}
          </Select>
        )}
      </ConfirmDialog>
    </div>
  );
}
