import { useState } from 'react';
import { adminApi, type Coupon } from '../api';
import { ApiError } from '../../api/client';
import { useAsync } from '../../lib/useAsync';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Checkbox, ConfirmDialog, ErrorState, Input, Modal, Select } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { PageHeader, Table, Td, Th, fromInputDate, rupees, toInputDate } from '../components/kit';
import { date, money } from '../../lib/format';

type Form = { id?: number; code: string; description: string; discount_type: 'percent' | 'fixed'; discount_value: string; max_discount: string; min_order: string; starts_at: string; expires_at: string; usage_limit: string; per_customer_limit: string; applies_to: 'all' | 'products' | 'categories'; product_ids: number[]; category_ids: number[]; is_active: boolean };
const BLANK: Form = { code: '', description: '', discount_type: 'percent', discount_value: '', max_discount: '', min_order: '0', starts_at: '', expires_at: '', usage_limit: '', per_customer_limit: '', applies_to: 'all', product_ids: [], category_ids: [], is_active: true };

function couponState(c: Coupon) {
  const now = Date.now();
  if (!c.is_active) return <Badge>Disabled</Badge>;
  if (c.expires_at && new Date(c.expires_at).getTime() <= now) return <Badge tone="danger">Expired</Badge>;
  if (c.starts_at && new Date(c.starts_at).getTime() > now) return <Badge tone="info">Scheduled</Badge>;
  if (c.usage_limit != null && c.used_count >= c.usage_limit) return <Badge tone="warn">Used up</Badge>;
  return <Badge tone="success">Active</Badge>;
}

export default function Coupons() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => adminApi.coupons(), []);
  const cats = useAsync(() => adminApi.categories(), []);
  const prods = useAsync(() => adminApi.products({ status: 'published', limit: 100 }), []);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<Coupon | null>(null);

  const open = (c?: Coupon) => {
    setErrors({});
    setForm(c ? {
      id: c.id, code: c.code, description: c.description, discount_type: c.discount_type, discount_value: c.discount_type === 'percent' ? String(c.discount_value) : rupees(c.discount_value),
      max_discount: rupees(c.max_discount_paise), min_order: rupees(c.min_order_paise), starts_at: toInputDate(c.starts_at), expires_at: toInputDate(c.expires_at),
      usage_limit: c.usage_limit == null ? '' : String(c.usage_limit), per_customer_limit: c.per_customer_limit == null ? '' : String(c.per_customer_limit),
      applies_to: c.applies_to, product_ids: c.product_ids, category_ids: c.category_ids, is_active: c.is_active,
    } : { ...BLANK });
  };
  const save = async () => {
    if (!form) return;
    const e: Record<string, string> = {};
    if (!/^[A-Z0-9_-]{3,40}$/.test(form.code)) e.code = '3–40 letters, numbers, dashes';
    const v = Number(form.discount_value);
    if (!(v > 0) || (form.discount_type === 'percent' && (v > 100 || !Number.isInteger(v)))) e.discount_value = form.discount_type === 'percent' ? 'Whole number 1–100' : 'Amount greater than zero';
    if (form.starts_at && form.expires_at && form.expires_at <= form.starts_at) e.expires_at = 'Must be after start';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const { id, ...rest } = form;
    const body = { ...rest, discount_value: v, max_discount: form.max_discount || null, min_order: form.min_order || 0, starts_at: fromInputDate(form.starts_at), expires_at: fromInputDate(form.expires_at), usage_limit: form.usage_limit || null, per_customer_limit: form.per_customer_limit || null };
    try { if (id) await adminApi.updateCoupon(id, body); else await adminApi.createCoupon(body); toast('Coupon saved'); setForm(null); reload(); }
    catch (err) { const ae = err as ApiError; setErrors(ae.fields); toast(ae.message, 'error'); } finally { setSaving(false); }
  };
  const set = (k: keyof Form) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => f && { ...f, [k]: ev.target.value });
  const toggleId = (k: 'product_ids' | 'category_ids', id: number) => setForm((f) => f && { ...f, [k]: f[k].includes(id) ? f[k].filter((x) => x !== id) : [...f[k], id] });

  return (
    <div>
      <PageHeader title="Discounts & coupons" crumbs={[{ label: 'Discounts' }]} subtitle="Coupons are validated and calculated on the server at checkout." actions={<Button size="sm" onClick={() => open()}><Icon name="plus" className="h-4 w-4" />New coupon</Button>} />
      {error ? <ErrorState error={error} onRetry={reload} /> : (
        <Table colSpan={7} loading={loading} empty={!loading && !data?.items.length ? 'No coupons yet.' : null} head={<tr><Th>Code</Th><Th>Discount</Th><Th>Conditions</Th><Th>Applies to</Th><Th>Usage</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr>}>
          {data?.items.map((c) => (
            <tr key={c.id} className="hover:bg-ivory/50">
              <Td><span className="font-mono font-semibold text-forest">{c.code}</span>{c.description && <span className="block text-xs text-mist">{c.description}</span>}</Td>
              <Td>{c.discount_type === 'percent' ? `${c.discount_value}%` : money(c.discount_value)}{c.max_discount_paise != null && <span className="block text-xs text-mist">max {money(c.max_discount_paise)}</span>}</Td>
              <Td className="text-xs text-mist">{c.min_order_paise > 0 && <>Min {money(c.min_order_paise)}<br /></>}{c.starts_at && <>From {date(c.starts_at)}<br /></>}{c.expires_at && <>Until {date(c.expires_at)}</>}</Td>
              <Td className="capitalize">{c.applies_to === 'all' ? 'Whole cart' : `${c.applies_to} (${c.applies_to === 'products' ? c.product_ids.length : c.category_ids.length})`}</Td>
              <Td>{c.used_count}{c.usage_limit != null && ` / ${c.usage_limit}`}{c.per_customer_limit != null && <span className="block text-xs text-mist">{c.per_customer_limit} per customer</span>}</Td>
              <Td>{couponState(c)}</Td>
              <Td className="text-right"><div className="flex justify-end gap-1"><button onClick={() => open(c)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory" aria-label={`Edit ${c.code}`}><Icon name="edit" className="h-4 w-4" /></button><button onClick={() => setDel(c)} className="grid h-8 w-8 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label={`Delete ${c.code}`}><Icon name="trash" className="h-4 w-4" /></button></div></Td>
            </tr>
          ))}
        </Table>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit coupon' : 'New coupon'} size="lg" footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save coupon</Button></>}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} error={errors.code} />
            <Input label="Description" optional value={form.description} onChange={set('description')} />
            <Select label="Type" value={form.discount_type} onChange={set('discount_type')}><option value="percent">Percentage</option><option value="fixed">Fixed amount (₹)</option></Select>
            <Input label={form.discount_type === 'percent' ? 'Percent off' : 'Amount off (₹)'} inputMode="decimal" value={form.discount_value} onChange={set('discount_value')} error={errors.discount_value} />
            {form.discount_type === 'percent' && <Input label="Maximum discount (₹)" optional value={form.max_discount} onChange={set('max_discount')} />}
            <Input label="Minimum order (₹)" value={form.min_order} onChange={set('min_order')} error={errors.min_order} />
            <Input label="Starts" optional type="datetime-local" value={form.starts_at} onChange={set('starts_at')} />
            <Input label="Expires" optional type="datetime-local" value={form.expires_at} onChange={set('expires_at')} error={errors.expires_at} />
            <Input label="Total usage limit" optional inputMode="numeric" value={form.usage_limit} onChange={set('usage_limit')} />
            <Input label="Per-customer limit" optional inputMode="numeric" value={form.per_customer_limit} onChange={set('per_customer_limit')} hint="Counted by account and email." />
            <Select className="sm:col-span-2" label="Applies to" value={form.applies_to} onChange={set('applies_to')}><option value="all">Whole cart</option><option value="categories">Specific categories</option><option value="products">Specific products</option></Select>
            {form.applies_to === 'categories' && <fieldset className="sm:col-span-2"><legend className="mb-2 text-[13px] font-semibold text-forest">Categories (subcategories included)</legend>{errors.category_ids && <p className="mb-2 text-[13px] text-[#9B2C2C]">{errors.category_ids}</p>}<div className="grid gap-2 sm:grid-cols-2">{cats.data?.items.map((c) => <Checkbox key={c.id} label={c.parent_name ? `${c.parent_name} › ${c.name}` : c.name} checked={form.category_ids.includes(c.id)} onChange={() => toggleId('category_ids', c.id)} />)}</div></fieldset>}
            {form.applies_to === 'products' && <fieldset className="sm:col-span-2"><legend className="mb-2 text-[13px] font-semibold text-forest">Products</legend>{errors.product_ids && <p className="mb-2 text-[13px] text-[#9B2C2C]">{errors.product_ids}</p>}<div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">{prods.data?.items.map((p) => <Checkbox key={p.id} label={p.name} checked={form.product_ids.includes(p.id)} onChange={() => toggleId('product_ids', p.id)} />)}</div></fieldset>}
            <Checkbox label="Enabled" checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} />
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!del} title={`Delete ${del?.code}?`} tone="danger" confirmLabel="Delete" body="Coupons already used on orders can’t be deleted — disable them instead." onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await adminApi.deleteCoupon(del.id); toast('Coupon deleted'); reload(); } catch (e) { toast((e as Error).message, 'error'); } setDel(null); }} />
    </div>
  );
}
