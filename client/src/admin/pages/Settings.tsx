import { useEffect, useState } from 'react';
import { adminApi } from '../api';
import { ApiError } from '../../api/client';
import { useAsync } from '../../lib/useAsync';
import { useToast } from '../../context/ToastContext';
import { useStore } from '../../context/StoreContext';
import { Button, Checkbox, ErrorState, Input, Skeleton, Textarea } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { Card, PageHeader } from '../components/kit';

/* eslint-disable @typescript-eslint/no-explicit-any */
const r = (p: number | null | undefined) => (p == null ? '' : String(p / 100));
const p = (v: string) => (v === '' ? null : Math.round(Number(v) * 100));

export default function Settings() {
  const toast = useToast();
  const { reload: reloadStore } = useStore();
  const { data, loading, error, reload } = useAsync(() => adminApi.settings(), []);
  const [s, setS] = useState<any>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (data) setS(structuredClone(data.settings)); }, [data]);

  if (loading || !s) return error ? <ErrorState error={error} onRetry={reload} /> : <Skeleton className="h-96 rounded-2xl" />;
  const upd = (path: string, v: unknown) => setS((prev: any) => { const n = structuredClone(prev); const keys = path.split('.'); let o = n; for (const k of keys.slice(0, -1)) o = o[k]; o[keys.at(-1)!] = v; return n; });
  const e = (k: string) => errors[k];

  const save = async () => {
    setSaving(true); setErrors({});
    try { await adminApi.saveSettings(s); toast('Settings saved'); reload(); reloadStore(); }
    catch (err) { const ae = err as ApiError; setErrors(ae.fields || {}); toast(ae.message, 'error'); } finally { setSaving(false); }
  };

  return (
    <div>
      <PageHeader title="Store settings" crumbs={[{ label: 'Settings' }]} subtitle="Provider credentials and secrets live in server environment variables — never here." actions={<Button size="sm" loading={saving} onClick={save}>Save settings</Button>} />
      {Object.keys(errors).length > 0 && <ul className="mb-4 rounded-xl bg-[#F6DEDE] px-4 py-3 text-[13px] text-[#8A2626]">{Object.entries(errors).map(([k, v]) => <li key={k}><strong>{k}</strong>: {v}</li>)}</ul>}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Store & contact">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Store name" value={s.store.name} onChange={(x) => upd('store.name', x.target.value)} error={e('store.name')} />
            <Input label="Tagline" value={s.store.tagline} onChange={(x) => upd('store.tagline', x.target.value)} />
            <Input label="Support email" value={s.store.email} onChange={(x) => upd('store.email', x.target.value)} error={e('store.email')} />
            <Input label="Phone" value={s.store.phone} onChange={(x) => upd('store.phone', x.target.value)} />
            <Input label="Support hours" value={s.store.support_hours} onChange={(x) => upd('store.support_hours', x.target.value)} />
            <Input label="WhatsApp number" optional value={s.store.whatsapp || ''} onChange={(x) => upd('store.whatsapp', x.target.value)} placeholder="e.g. +91 98xxxxxxxx" hint="Shows the floating WhatsApp chat button. Leave empty to hide it." />
            <Input label="Currency" value="INR (₹)" disabled hint="Prices are stored in paise." />
            <Textarea className="sm:col-span-2" label="Address" value={s.store.address} onChange={(x) => upd('store.address', x.target.value)} />
          </div>
        </Card>
        <Card title="Shipping">
          <div className="space-y-4">
            {s.shipping.methods.map((m: any, i: number) => (
              <div key={m.code} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-2">
                <Input label="Label" value={m.label} onChange={(x) => upd(`shipping.methods.${i}.label`, x.target.value)} />
                <Input label="Description" value={m.description} onChange={(x) => upd(`shipping.methods.${i}.description`, x.target.value)} />
                <Input label="Fee (₹)" inputMode="decimal" value={r(m.fee_paise)} onChange={(x) => upd(`shipping.methods.${i}.fee_paise`, p(x.target.value) ?? 0)} />
                <Input label="Free over (₹)" optional inputMode="decimal" value={r(m.free_over_paise)} onChange={(x) => upd(`shipping.methods.${i}.free_over_paise`, p(x.target.value))} hint="Leave empty for no free threshold" />
                <Checkbox label={`Enabled (code: ${m.code})`} checked={m.enabled} onChange={(v) => upd(`shipping.methods.${i}.enabled`, v)} />
              </div>
            ))}
            <Textarea label="Delivery note" value={s.shipping.delivery_note} onChange={(x) => upd('shipping.delivery_note', x.target.value)} />
          </div>
        </Card>
        <Card title="Payments">
          <div className="space-y-4">
            <Checkbox label="Cash on delivery" checked={s.payments.cod.enabled} onChange={(v) => upd('payments.cod.enabled', v)} />
            <Input label="COD maximum order (₹)" optional value={r(s.payments.cod.max_order_paise)} onChange={(x) => upd('payments.cod.max_order_paise', p(x.target.value))} />
            <Checkbox label="Development test payments (simulated)" description={data?.dev_payments_allowed ? 'Simulates payment without charging anyone. Disable in production.' : 'Disabled on this server (ENABLE_DEV_PAYMENTS=false).'} checked={s.payments.dev_simulated.enabled} disabled={!data?.dev_payments_allowed} onChange={(v) => upd('payments.dev_simulated.enabled', v)} />
            <p className="flex gap-2 rounded-xl bg-ivory px-3 py-2 text-xs text-mist"><Icon name="lock" className="h-4 w-4 shrink-0" />A real payment provider can be added on the server once credentials are configured via environment variables.</p>
          </div>
        </Card>
        <Card title="Tax">
          <div className="grid gap-4 sm:grid-cols-2">
            <Checkbox label="Tax enabled" checked={s.tax.enabled} onChange={(v) => upd('tax.enabled', v)} />
            <Checkbox label="Prices include tax" checked={s.tax.inclusive} onChange={(v) => upd('tax.inclusive', v)} />
            <Input label="Label" value={s.tax.label} onChange={(x) => upd('tax.label', x.target.value)} />
            <Input label="Rate (%)" inputMode="decimal" value={String(s.tax.rate_percent)} onChange={(x) => upd('tax.rate_percent', Number(x.target.value) || 0)} error={e('tax.rate_percent')} />
          </div>
        </Card>
        <Card title="Inventory & returns">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Default low-stock threshold" inputMode="numeric" value={String(s.inventory.low_stock_default)} onChange={(x) => upd('inventory.low_stock_default', Number(x.target.value.replace(/\D/g, '')) || 0)} />
            <Input label="Return window (days)" inputMode="numeric" value={String(s.returns.window_days)} onChange={(x) => upd('returns.window_days', Number(x.target.value.replace(/\D/g, '')) || 0)} />
            <Textarea className="sm:col-span-2" label="Returns summary" value={s.returns.summary} onChange={(x) => upd('returns.summary', x.target.value)} hint="Shown on product pages. Edit the full policy under Content → Pages." />
          </div>
        </Card>
        <Card title="Maintenance">
          <div className="space-y-4">
            <Checkbox label="Pause checkout (maintenance mode)" description="Browsing stays available; customers can’t place orders." checked={s.maintenance.enabled} onChange={(v) => upd('maintenance.enabled', v)} />
            <Textarea label="Message shown to customers" value={s.maintenance.message} onChange={(x) => upd('maintenance.message', x.target.value)} />
          </div>
        </Card>
      </div>
    </div>
  );
}
