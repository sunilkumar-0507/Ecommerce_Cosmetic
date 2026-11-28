import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { accountApi } from '../../api/store';
import { ApiError } from '../../api/client';
import type { Address } from '../../api/types';
import { useAsync } from '../../lib/useAsync';
import { useSeo } from '../../lib/seo';
import { Button, ButtonLink, Checkbox, ConfirmDialog, Container, EmptyState, ErrorState, Input, Modal, Pagination, Select, Skeleton, Textarea } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { cx, date, money } from '../../lib/format';
import { OrderSummary, OrderTimeline, StatusBadge } from './OrderParts';
import { INDIAN_STATES } from '../Checkout';

export function AccountLayout() {
  const { user, ready, logout } = useAuth();
  const nav = useNavigate();
  useSeo({ title: 'Your account — Qirevane', noindex: true });
  if (!ready) return <Container className="py-14"><Skeleton className="h-64" /></Container>;
  if (!user) return <Navigate to="/login?next=/account" replace />;
  if (user.is_staff) return <Navigate to="/admin" replace />;
  const link = ({ isActive }: { isActive: boolean }) => cx('whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition', isActive ? 'bg-forest text-ivory' : 'text-forest hover:bg-forest/5');
  return (
    <Container className="py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm text-mist">Welcome back</p><h1 className="font-serif text-4xl font-light text-forest">{user.first_name}</h1></div>
        <Button variant="ghost" size="sm" onClick={async () => { await logout(); nav('/'); }}><Icon name="logout" className="h-4 w-4" />Sign out</Button>
      </div>
      <nav className="-mx-4 mt-8 flex gap-1 overflow-x-auto px-4 pb-2" aria-label="Account">
        <NavLink to="/account" end className={link}>Orders</NavLink>
        <NavLink to="/account/addresses" className={link}>Addresses</NavLink>
        <NavLink to="/account/reviews" className={link}>Reviews</NavLink>
        <NavLink to="/account/profile" className={link}>Profile</NavLink>
      </nav>
      <div className="mt-8"><Outlet /></div>
    </Container>
  );
}

export function OrdersPage() {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(() => accountApi.orders(page), [page]);
  if (loading) return <Skeleton className="h-64" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data?.items.length) return <EmptyState icon="bag" title="No orders yet" body="When you place an order it will appear here." action={<ButtonLink to="/shop">Start shopping</ButtonLink>} />;
  return (
    <div>
      <ul className="divide-y divide-line rounded-3xl bg-ivory-card ring-1 ring-line">
        {data.items.map((o) => (
          <li key={o.order_number}>
            <Link to={`/account/orders/${o.order_number}`} className="flex items-center gap-4 p-5 hover:bg-sage-wash/50">
              {o.image_url && <img src={o.image_url} alt="" className="h-16 w-14 rounded-lg bg-ivory-deep object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-forest">{o.order_number}</p>
                <p className="text-sm text-mist">{date(o.placed_at)} · {o.item_count} item{o.item_count === 1 ? '' : 's'}</p>
              </div>
              <div className="hidden text-right sm:block"><p className="font-semibold text-forest">{money(o.total_paise)}</p></div>
              <StatusBadge status={o.fulfillment_status} />
              <Icon name="chevron-right" className="h-4 w-4 text-mist" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-6"><Pagination page={data.page} pages={data.pages} onPage={setPage} /></div>
    </div>
  );
}

export function OrderDetailPage() {
  const { number = '' } = useParams();
  const { data, loading, error, reload } = useAsync(() => accountApi.order(number), [number]);
  if (loading) return <Skeleton className="h-96" />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Link to="/account" className="text-sm text-mist hover:text-forest">← All orders</Link><h2 className="mt-1 font-serif text-2xl text-forest">Order {data.order_number}</h2><p className="text-sm text-mist">Placed {date(data.placed_at)}</p></div>
        <StatusBadge status={data.fulfillment_status} />
      </div>
      <OrderTimeline order={data} />
      <OrderSummary order={data} reviewLinks />
    </div>
  );
}

const EMPTY_ADDR = { label: 'Home', full_name: '', phone: '', line1: '', line2: '', city: '', state: '', postal_code: '', is_default: false };

export function AddressesPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => accountApi.addresses(), []);
  const [edit, setEdit] = useState<(typeof EMPTY_ADDR & { id?: number }) | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<Address | null>(null);

  const save = async () => {
    if (!edit) return;
    setSaving(true);
    setErrors({});
    try {
      const { id, ...body } = edit;
      if (id) await accountApi.updateAddress(id, body); else await accountApi.createAddress(body);
      toast('Address saved');
      setEdit(null);
      reload();
    } catch (e) {
      const ae = e as ApiError;
      setErrors(ae.fields || {});
      if (!Object.keys(ae.fields || {}).length) toast(ae.message, 'error');
    } finally { setSaving(false); }
  };
  const set = (k: keyof typeof EMPTY_ADDR) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdit((x) => x && { ...x, [k]: e.target.value });

  if (loading) return <Skeleton className="h-48" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.items.map((a) => (
          <div key={a.id} className="rounded-3xl bg-ivory-card p-5 text-sm ring-1 ring-line">
            <p className="font-semibold text-forest">{a.label}{a.is_default ? <span className="ml-2 text-xs font-normal text-moss">Default</span> : null}</p>
            <p className="mt-2 text-mist">{a.full_name}<br />{a.line1}{a.line2 && `, ${a.line2}`}<br />{a.city}, {a.state} {a.postal_code}<br />{a.phone}</p>
            <div className="mt-4 flex gap-4">
              <button className="font-semibold text-forest underline" onClick={() => setEdit({ ...EMPTY_ADDR, ...a, line2: a.line2 || '', is_default: !!a.is_default })}>Edit</button>
              <button className="text-mist underline hover:text-clay-dark" onClick={() => setDel(a)}>Delete</button>
            </div>
          </div>
        ))}
        <button onClick={() => { setErrors({}); setEdit({ ...EMPTY_ADDR }); }} className="flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-line text-sm font-semibold text-forest hover:border-forest"><Icon name="plus" />Add address</button>
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit address' : 'New address'} footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save address</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Label" value={edit.label} onChange={set('label')} error={errors.label} placeholder="Home, Work…" />
            <Input label="Mobile number" value={edit.phone} onChange={set('phone')} error={errors.phone} />
            <Input className="sm:col-span-2" label="Full name" value={edit.full_name} onChange={set('full_name')} error={errors.full_name} />
            <Input className="sm:col-span-2" label="Address" value={edit.line1} onChange={set('line1')} error={errors.line1} />
            <Input className="sm:col-span-2" label="Apartment, landmark" optional value={edit.line2} onChange={set('line2')} />
            <Input label="City" value={edit.city} onChange={set('city')} error={errors.city} />
            <Select label="State" value={edit.state} onChange={set('state')} error={errors.state}><option value="">Choose…</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</Select>
            <Input label="PIN code" value={edit.postal_code} maxLength={6} onChange={set('postal_code')} error={errors.postal_code} />
            <div className="flex items-end"><Checkbox label="Make default" checked={edit.is_default} onChange={(v) => setEdit({ ...edit, is_default: v })} /></div>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!del} title="Delete address?" body="This address will be removed from your account." confirmLabel="Delete" tone="danger" onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; await accountApi.deleteAddress(del.id).catch((e) => toast(e.message, 'error')); setDel(null); reload(); }} />
    </div>
  );
}

export function ReviewsPage() {
  const toast = useToast();
  const [sp] = useSearchParams();
  const reviewable = useAsync(() => accountApi.reviewable(), []);
  const mine = useAsync(() => accountApi.reviews(), []);
  const [form, setForm] = useState<{ product_id: number; name: string; rating: number; title: string; body: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const pid = Number(sp.get('product'));
    const item = reviewable.data?.items.find((i) => i.product_id === pid);
    if (item) setForm({ product_id: item.product_id, name: item.name, rating: 5, title: '', body: '' });
  }, [sp, reviewable.data]);

  const submit = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const r = await accountApi.submitReview({ product_id: form.product_id, rating: form.rating, title: form.title, body: form.body });
      toast(r.message);
      setForm(null);
      reviewable.reload();
      mine.reload();
    } catch (e) {
      const ae = e as ApiError;
      setErrors(ae.fields || {});
      if (!Object.keys(ae.fields || {}).length) toast(ae.message, 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-4 font-serif text-2xl text-forest">Ready to review</h2>
        {reviewable.loading ? <Skeleton className="h-24" /> : !reviewable.data?.items.length ? <p className="text-sm text-mist">Products from delivered orders that you haven’t reviewed will appear here.</p> : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reviewable.data.items.map((i) => (
              <div key={i.product_id} className="flex items-center gap-4 rounded-2xl bg-ivory-card p-4 ring-1 ring-line">
                <img src={i.image_url || ''} alt="" className="h-16 w-14 rounded-lg object-cover" />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold text-forest">{i.name}</p><button className="mt-1 text-sm font-semibold text-moss underline" onClick={() => { setErrors({}); setForm({ product_id: i.product_id, name: i.name, rating: 5, title: '', body: '' }); }}>Write a review</button></div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h2 className="mb-4 font-serif text-2xl text-forest">Your reviews</h2>
        {mine.loading ? <Skeleton className="h-24" /> : !mine.data?.items.length ? <p className="text-sm text-mist">You haven’t written any reviews yet.</p> : (
          <ul className="divide-y divide-line rounded-3xl bg-ivory-card ring-1 ring-line">
            {mine.data.items.map((r) => (
              <li key={r.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2"><Link to={`/products/${r.product_slug}`} className="font-semibold text-forest hover:underline">{r.product_name}</Link><StatusBadge status={r.status} /></div>
                <p className="mt-1 text-sm text-clay">{'★'.repeat(r.rating)}<span className="text-line">{'★'.repeat(5 - r.rating)}</span></p>
                <p className="mt-1 font-semibold text-forest">{r.title}</p><p className="text-sm text-mist">{r.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Modal open={!!form} onClose={() => setForm(null)} title={`Review ${form?.name || ''}`} footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button loading={saving} onClick={submit}>Submit review</Button></>}>
        {form && (
          <div className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-[13px] font-semibold text-forest">Your rating</legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setForm({ ...form, rating: n })} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={form.rating === n} className={cx('text-3xl', n <= form.rating ? 'text-clay' : 'text-line')}>★</button>
                ))}
              </div>
            </fieldset>
            <Input label="Title" value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} />
            <Textarea label="Your review" value={form.body} maxLength={3000} onChange={(e) => setForm({ ...form, body: e.target.value })} error={errors.body} hint="Share how it felt and how you used it. Reviews are moderated before they appear." />
          </div>
        )}
      </Modal>
    </div>
  );
}

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [p, setP] = useState({ first_name: user?.first_name || '', last_name: user?.last_name || '', phone: user?.phone || '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy('p'); setErrors({});
    try { const r = await accountApi.updateProfile(p); setUser(r.user); toast('Profile updated'); }
    catch (err) { setErrors((err as ApiError).fields || {}); toast((err as Error).message, 'error'); } finally { setBusy(null); }
  };
  const savePw = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy('pw'); setErrors({});
    try { await accountApi.changePassword(pw.current, pw.next); setPw({ current: '', next: '' }); toast('Password changed. Other devices have been signed out.'); }
    catch (err) { const ae = err as ApiError; setErrors(Object.fromEntries(Object.entries(ae.fields || {}).map(([k, v]) => [k === 'new_password' ? 'next' : k, v]))); toast(ae.message, 'error'); } finally { setBusy(null); }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <form onSubmit={saveProfile} className="space-y-4 rounded-3xl bg-ivory-card p-6 ring-1 ring-line">
        <h2 className="font-serif text-2xl text-forest">Profile</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" value={p.first_name} onChange={(e) => setP({ ...p, first_name: e.target.value })} error={errors.first_name} />
          <Input label="Last name" value={p.last_name} onChange={(e) => setP({ ...p, last_name: e.target.value })} />
        </div>
        <Input label="Email" value={user?.email || ''} disabled hint="Contact support to change your email address." />
        <Input label="Mobile number" optional value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} error={errors.phone} />
        <Button type="submit" loading={busy === 'p'}>Save changes</Button>
      </form>
      <form onSubmit={savePw} className="space-y-4 rounded-3xl bg-ivory-card p-6 ring-1 ring-line">
        <h2 className="font-serif text-2xl text-forest">Change password</h2>
        <Input label="Current password" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
        <Input label="New password" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} error={errors.next} hint="At least 10 characters, including a letter and a number." />
        <Button type="submit" loading={busy === 'pw'} disabled={!pw.current || !pw.next}>Update password</Button>
      </form>
    </div>
  );
}
