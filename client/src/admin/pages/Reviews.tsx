import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi, type AdminReview } from '../api';
import { useAsync } from '../../lib/useAsync';
import { useToast } from '../../context/ToastContext';
import { Button, Checkbox, ErrorState, Input, Modal, Pagination, Skeleton, Stars } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { FilterSelect, PageHeader } from '../components/kit';
import { StatusBadge } from '../../pages/account/OrderParts';
import { dateTime } from '../../lib/format';

export default function Reviews() {
  const [sp, setSp] = useSearchParams();
  const toast = useToast();
  const status = sp.get('status') ?? 'pending';
  const page = Number(sp.get('page') || 1);
  const { data, loading, error, reload } = useAsync(() => adminApi.reviews({ status: status || undefined, page }), [status, page]);
  const [mod, setMod] = useState<{ r: AdminReview; status: 'approved' | 'rejected' | 'pending'; note: string; featured: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!mod) return;
    setBusy(true);
    try { await adminApi.moderate(mod.r.id, { status: mod.status, moderation_note: mod.note || undefined, is_featured: mod.featured }); toast(`Review ${mod.status}`); setMod(null); reload(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Reviews" crumbs={[{ label: 'Reviews' }]} subtitle="Only approved reviews appear on the storefront. Reviews can only be written by customers with a delivered order." />
      <div className="mb-4"><FilterSelect label="Status" value={status} onChange={(v) => setSp(v ? { status: v } : { status: '' })} options={[{ value: 'pending', label: 'Pending moderation' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: '', label: 'All reviews' }]} /></div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading ? <Skeleton className="h-64 rounded-2xl" /> : !data?.items.length ? (
        <div className="rounded-2xl border border-line bg-white p-10 text-center text-sm text-mist">No reviews in this view.</div>
      ) : (
        <ul className="space-y-3">
          {data.items.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} showCount={false} size="h-3.5 w-3.5" /><StatusBadge status={r.status} />{r.is_featured && <span className="text-xs font-semibold text-clay">Featured on homepage</span>}</div>
                  <p className="mt-2 font-semibold text-forest">{r.title}</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-charcoal/85">{r.body}</p>
                  <p className="mt-2 text-xs text-mist">{r.author} ({r.author_email}) on <a href={`/products/${r.product_slug}`} target="_blank" rel="noopener" className="underline">{r.product_name}</a> · {dateTime(r.created_at)}{r.is_verified_purchase && ' · verified purchase'}</p>
                  {r.moderation_note && <p className="mt-1 text-xs text-mist">Moderation note: {r.moderation_note}</p>}
                </div>
                <div className="flex gap-2">
                  {r.status !== 'approved' && <Button size="sm" onClick={() => setMod({ r, status: 'approved', note: r.moderation_note || '', featured: r.is_featured })}><Icon name="check" className="h-4 w-4" />Approve</Button>}
                  {r.status === 'approved' && <Button size="sm" variant="secondary" onClick={() => setMod({ r, status: 'approved', note: r.moderation_note || '', featured: r.is_featured })}>Edit</Button>}
                  {r.status !== 'rejected' && <Button size="sm" variant="ghost" className="text-[#9B2C2C]" onClick={() => setMod({ r, status: 'rejected', note: '', featured: false })}>Reject</Button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && <div className="mt-6"><Pagination page={data.page} pages={data.pages} onPage={(n) => { const x = new URLSearchParams(sp); x.set('page', String(n)); setSp(x); }} /></div>}
      <Modal open={!!mod} onClose={() => setMod(null)} title={mod?.status === 'rejected' ? 'Reject review' : 'Approve review'} footer={<><Button variant="ghost" onClick={() => setMod(null)}>Cancel</Button><Button loading={busy} variant={mod?.status === 'rejected' ? 'danger' : 'primary'} onClick={submit}>{mod?.status === 'rejected' ? 'Reject' : 'Approve'}</Button></>}>
        {mod && (
          <div className="space-y-4">
            <Input label="Moderation note (internal)" optional value={mod.note} onChange={(e) => setMod({ ...mod, note: e.target.value })} maxLength={255} placeholder={mod.status === 'rejected' ? 'e.g. contains personal information' : ''} />
            {mod.status === 'approved' && <Checkbox label="Feature on the homepage" description="Featured reviews are shown first in the testimonials section." checked={mod.featured} onChange={(v) => setMod({ ...mod, featured: v })} />}
            <p className="text-xs text-mist">Review text can’t be edited by staff — approve or reject it as written.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
