import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { accountApi, cartApi } from '../api/store';
import { ApiError } from '../api/client';
import type { Address, Totals } from '../api/types';
import { useSeo } from '../lib/seo';
import { Button, ButtonLink, Checkbox, Container, EmptyState, Input, Select, Skeleton, Textarea } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { cx, money } from '../lib/format';

export const INDIAN_STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

interface Form { email: string; phone: string; full_name: string; line1: string; line2: string; city: string; state: string; postal_code: string; note: string }
const EMPTY: Form = { email: '', phone: '', full_name: '', line1: '', line2: '', city: '', state: '', postal_code: '', note: '' };

/** Client-side checks mirror the server's (which remain authoritative). */
export function validateCheckout(f: Form) {
  const e: Partial<Record<keyof Form, string>> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (!/^(\+91[\s-]?)?[6-9]\d{9}$/.test(f.phone.trim())) e.phone = 'Enter a valid 10-digit Indian mobile number';
  if (f.full_name.trim().length < 2) e.full_name = 'Enter the recipient name';
  if (f.line1.trim().length < 3) e.line1 = 'Enter the street address';
  if (f.city.trim().length < 2) e.city = 'Enter the city';
  if (!f.state) e.state = 'Choose a state';
  if (!/^[1-9]\d{5}$/.test(f.postal_code.trim())) e.postal_code = 'Enter a valid 6-digit PIN code';
  return e;
}

export default function Checkout() {
  const { cart, loading: cartLoading, refresh, setCart } = useCart();
  const { user } = useAuth();
  const { store } = useStore();
  const toast = useToast();
  const nav = useNavigate();
  useSeo({ title: 'Checkout — Qirevane', noindex: true });

  const [f, setF] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<number | 'new'>('new');
  const [saveAddress, setSaveAddress] = useState(true);
  const [shipping, setShipping] = useState('standard');
  const [payment, setPayment] = useState<'cod' | 'dev_simulated' | ''>('');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<string | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [simulateDecline, setSimulateDecline] = useState(false);
  const [formError, setFormError] = useState<{ message: string; details?: string[] } | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const methods = store?.settings.shipping.methods || [];
  const payments = store?.settings.payments.methods || [];
  useEffect(() => { if (methods.length && !methods.some((m) => m.code === shipping)) setShipping(methods[0].code); }, [methods, shipping]);
  useEffect(() => { if (!payment && payments.length) setPayment(payments[0].code); }, [payments, payment]);

  useEffect(() => {
    if (!user) return;
    setF((x) => ({ ...x, email: user.email, phone: x.phone || user.phone || '', full_name: x.full_name || `${user.first_name} ${user.last_name}`.trim() }));
    accountApi.addresses().then((r) => {
      setAddresses(r.items);
      const def = r.items.find((a) => a.is_default) || r.items[0];
      if (def) pickAddress(def);
    }).catch(() => {});
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickAddress = (a: Address) => {
    setAddressId(a.id);
    setF((x) => ({ ...x, full_name: a.full_name, phone: a.phone, line1: a.line1, line2: a.line2 || '', city: a.city, state: a.state, postal_code: a.postal_code }));
  };

  // Server-side quote: prices, coupon, shipping and tax are always computed by the API.
  useEffect(() => {
    if (!cart.item_count) { setTotals(null); return; }
    let live = true;
    setQuoting(true);
    cartApi.quote({ coupon_code: coupon, shipping_method: shipping, email: f.email || undefined })
      .then((r) => { if (!live) return; setTotals(r.totals); setCart(r.cart); })
      .catch((e) => live && toast(e.message, 'error'))
      .finally(() => live && setQuoting(false));
    return () => { live = false; };
  }, [coupon, shipping, cart.item_count, cart.subtotal]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setF((x) => ({ ...x, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
    if (['full_name', 'line1', 'line2', 'city', 'state', 'postal_code'].includes(k) && addressId !== 'new') setAddressId('new');
  };

  const codBlocked = payment === 'cod' && totals && payments.find((p) => p.code === 'cod')?.max_order_paise != null && totals.total > (payments.find((p) => p.code === 'cod')!.max_order_paise as number);

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const errs = validateCheckout(f);
    setErrors(errs);
    if (Object.keys(errs).length) { topRef.current?.scrollIntoView({ behavior: 'smooth' }); return; }
    if (!payment) { setFormError({ message: 'Choose a payment method.' }); return; }
    setPlacing(true);
    try {
      const r = await cartApi.checkout({
        email: f.email.trim(), phone: f.phone.trim(), shipping_method: shipping, payment_method: payment, coupon_code: coupon,
        note: f.note.trim() || undefined, save_address: !!user && addressId === 'new' && saveAddress, simulate_decline: payment === 'dev_simulated' && simulateDecline,
        address: { full_name: f.full_name.trim(), line1: f.line1.trim(), line2: f.line2.trim(), city: f.city.trim(), state: f.state, postal_code: f.postal_code.trim() },
      });
      try { sessionStorage.setItem(`qv-order-${r.order_number}`, r.access_token); } catch { /* private mode */ }
      await refresh();
      nav(`/order/${r.order_number}`, { replace: true, state: { token: r.access_token, placed: true } });
    } catch (err) {
      const ae = err as ApiError;
      if (ae.fields && Object.keys(ae.fields).length) {
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(ae.fields)) mapped[k.replace(/^address\./, '')] = v;
        setErrors(mapped);
      }
      setFormError({ message: ae.message, details: Array.isArray(ae.details) ? (ae.details as string[]) : undefined });
      if (ae.status === 409) refresh();
      topRef.current?.scrollIntoView({ behavior: 'smooth' });
    } finally {
      setPlacing(false);
    }
  };

  if (cartLoading) return <Container className="py-14"><Skeleton className="h-96" /></Container>;
  if (!cart.items.length) return <Container className="py-14"><EmptyState icon="bag" title="Your bag is empty" body="Add something to your bag to check out." action={<ButtonLink to="/shop">Shop now</ButtonLink>} /></Container>;

  return (
    <Container className="py-10 sm:py-14">
      <div ref={topRef} className="scroll-mt-28" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-serif text-4xl font-light text-forest">Checkout</h1>
        {!user && <p className="text-sm text-mist">Have an account? <Link to="/login?next=/checkout" className="font-semibold text-forest underline">Sign in</Link> for faster checkout.</p>}
      </div>
      {store?.settings.maintenance.enabled && <p className="mt-4 rounded-xl bg-clay-soft px-4 py-3 text-sm text-clay-dark">{store.settings.maintenance.message || 'Checkout is temporarily paused.'}</p>}
      {formError && (
        <div className="mt-6 rounded-xl bg-clay-soft px-4 py-3 text-sm text-clay-dark" role="alert">
          <p className="font-semibold">{formError.message}</p>
          {formError.details && <ul className="mt-1 list-disc pl-5">{formError.details.map((d) => <li key={d}>{d}</li>)}</ul>}
        </div>
      )}

      <form onSubmit={placeOrder} noValidate className="mt-8 grid gap-10 lg:grid-cols-[1fr_400px]">
        <div className="space-y-10">
          <section aria-labelledby="contact-h">
            <h2 id="contact-h" className="mb-4 font-serif text-2xl text-forest">Contact</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Email" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={errors.email} disabled={!!user} hint={user ? 'Order updates go to your account email.' : undefined} />
              <Input label="Mobile number" type="tel" autoComplete="tel" inputMode="tel" value={f.phone} onChange={set('phone')} error={errors.phone} placeholder="98765 43210" />
            </div>
          </section>

          <section aria-labelledby="ship-h">
            <h2 id="ship-h" className="mb-4 font-serif text-2xl text-forest">Delivery address</h2>
            {addresses.length > 0 && (
              <div className="mb-5 grid gap-3 sm:grid-cols-2">
                {addresses.map((a) => (
                  <label key={a.id} className={cx('cursor-pointer rounded-2xl border p-4 text-sm transition', addressId === a.id ? 'border-forest bg-sage-wash' : 'border-line hover:border-forest/40')}>
                    <input type="radio" name="addr" className="sr-only" checked={addressId === a.id} onChange={() => pickAddress(a)} />
                    <span className="font-semibold text-forest">{a.label}{a.is_default ? ' · Default' : ''}</span>
                    <span className="mt-1 block text-mist">{a.full_name}, {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.postal_code}</span>
                  </label>
                ))}
                <label className={cx('flex cursor-pointer items-center gap-2 rounded-2xl border p-4 text-sm font-semibold text-forest', addressId === 'new' ? 'border-forest bg-sage-wash' : 'border-dashed border-line')}>
                  <input type="radio" name="addr" className="sr-only" checked={addressId === 'new'} onChange={() => { setAddressId('new'); setF((x) => ({ ...x, line1: '', line2: '', city: '', state: '', postal_code: '' })); }} />
                  <Icon name="plus" className="h-4 w-4" />Use a new address
                </label>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Input className="sm:col-span-2" label="Full name" autoComplete="name" value={f.full_name} onChange={set('full_name')} error={errors.full_name} />
              <Input className="sm:col-span-2" label="Address" autoComplete="address-line1" value={f.line1} onChange={set('line1')} error={errors.line1} placeholder="House / flat, street" />
              <Input className="sm:col-span-2" label="Apartment, landmark" optional autoComplete="address-line2" value={f.line2} onChange={set('line2')} />
              <Input label="City" autoComplete="address-level2" value={f.city} onChange={set('city')} error={errors.city} />
              <Select label="State" autoComplete="address-level1" value={f.state} onChange={set('state')} error={errors.state}>
                <option value="">Choose…</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
              </Select>
              <Input label="PIN code" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={f.postal_code} onChange={set('postal_code')} error={errors.postal_code} />
            </div>
            {user && addressId === 'new' && <div className="mt-4"><Checkbox label="Save this address to my account" checked={saveAddress} onChange={setSaveAddress} /></div>}
          </section>

          <section aria-labelledby="method-h">
            <h2 id="method-h" className="mb-4 font-serif text-2xl text-forest">Shipping method</h2>
            <div className="space-y-3">
              {methods.map((m) => {
                const free = m.free_over_paise != null && totals && totals.subtotal - totals.discount >= m.free_over_paise;
                return (
                  <label key={m.code} className={cx('flex cursor-pointer items-center justify-between gap-4 rounded-2xl border p-4 transition', shipping === m.code ? 'border-forest bg-sage-wash' : 'border-line hover:border-forest/40')}>
                    <span className="flex items-center gap-3">
                      <input type="radio" name="ship" value={m.code} checked={shipping === m.code} onChange={() => setShipping(m.code)} className="accent-forest" />
                      <span><span className="block text-sm font-semibold text-forest">{m.label}</span><span className="text-[13px] text-mist">{m.description}{m.free_over_paise != null && ` · free over ${money(m.free_over_paise)}`}</span></span>
                    </span>
                    <span className="text-sm font-semibold text-forest">{free ? 'Free' : money(m.fee_paise)}</span>
                  </label>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="pay-h">
            <h2 id="pay-h" className="mb-4 font-serif text-2xl text-forest">Payment</h2>
            {payments.length === 0 ? <p className="text-sm text-clay-dark">No payment methods are currently available.</p> : (
              <div className="space-y-3">
                {payments.map((p) => (
                  <label key={p.code} className={cx('block cursor-pointer rounded-2xl border p-4 transition', payment === p.code ? 'border-forest bg-sage-wash' : 'border-line hover:border-forest/40')}>
                    <span className="flex items-center gap-3">
                      <input type="radio" name="pay" checked={payment === p.code} onChange={() => setPayment(p.code)} className="accent-forest" />
                      <span className="text-sm font-semibold text-forest">{p.label}</span>
                    </span>
                    {p.code === 'dev_simulated' && payment === p.code && (
                      <div className="mt-3 rounded-xl bg-[#FBEFD5] p-3 text-[13px] text-[#7A5410]">
                        <p className="font-semibold">Development payment mode</p>
                        <p className="mt-1">No real payment provider is connected. This simulates a successful payment — no money is charged and no card details are collected.</p>
                        <div className="mt-2"><Checkbox label="Simulate a declined payment (to test failure handling)" checked={simulateDecline} onChange={setSimulateDecline} /></div>
                      </div>
                    )}
                    {p.code === 'cod' && payment === p.code && <p className="mt-2 pl-7 text-[13px] text-mist">Pay in cash when your order is delivered.{p.max_order_paise ? ` Available on orders up to ${money(p.max_order_paise)}.` : ''}</p>}
                  </label>
                ))}
              </div>
            )}
            {codBlocked && <p className="mt-3 text-sm text-clay-dark">Cash on delivery isn’t available for this order value. Please choose another method.</p>}
          </section>

          <Textarea label="Order note" optional value={f.note} onChange={set('note')} maxLength={500} placeholder="Delivery instructions, gift note…" />
        </div>

        <aside className="h-fit space-y-5 rounded-3xl bg-ivory-card p-6 ring-1 ring-line lg:sticky lg:top-28" aria-labelledby="sum-h">
          <h2 id="sum-h" className="font-serif text-xl text-forest">Order summary</h2>
          <ul className="max-h-72 space-y-4 overflow-y-auto pr-1">
            {cart.items.map((it) => (
              <li key={it.id} className="flex gap-3">
                <div className="relative shrink-0"><img src={it.image_url || ''} alt="" className="h-16 w-14 rounded-lg bg-ivory-deep object-cover" /><span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-forest px-1 text-[10px] font-bold text-ivory">{it.quantity}</span></div>
                <div className="min-w-0 flex-1 text-sm"><p className="truncate font-semibold text-forest">{it.name}</p>{it.variant_name && <p className="text-xs text-mist">{it.variant_name}</p>}{it.issue && <p className="text-xs font-semibold text-clay-dark">{it.issue}</p>}</div>
                <p className="text-sm font-semibold text-forest">{money(it.line_total)}</p>
              </li>
            ))}
          </ul>

          <div>
            {coupon && totals?.coupon?.ok ? (
              <div className="flex items-center justify-between rounded-xl bg-sage-wash px-4 py-3 text-sm">
                <span><span className="font-semibold text-forest">{totals.coupon.code}</span>{totals.coupon.description && <span className="block text-xs text-mist">{totals.coupon.description}</span>}</span>
                <button type="button" onClick={() => { setCoupon(null); setCouponInput(''); }} className="text-xs font-semibold text-forest underline">Remove</button>
              </div>
            ) : (
              <div>
                <label htmlFor="coupon" className="mb-1.5 block text-[13px] font-semibold text-forest">Coupon code</label>
                <div className="flex gap-2">
                  <input id="coupon" value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white/70 px-4 text-sm uppercase focus:border-forest focus:outline-none" placeholder="Enter code" />
                  <Button type="button" variant="secondary" disabled={!couponInput.trim()} loading={quoting && !!couponInput && coupon === couponInput.trim()} onClick={() => setCoupon(couponInput.trim())}>Apply</Button>
                </div>
                {coupon && totals?.coupon && !totals.coupon.ok && <p className="mt-1.5 text-[13px] text-[#9B2C2C]" role="alert">{totals.coupon.error}</p>}
              </div>
            )}
          </div>

          <dl className={cx('space-y-2 border-t border-line pt-4 text-sm', quoting && 'opacity-60')} aria-busy={quoting}>
            <div className="flex justify-between"><dt className="text-mist">Subtotal</dt><dd className="text-forest">{money(totals?.subtotal ?? cart.subtotal)}</dd></div>
            {!!totals?.discount && <div className="flex justify-between"><dt className="text-mist">Discount</dt><dd className="text-moss">−{money(totals.discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-mist">Shipping</dt><dd className="text-forest">{totals ? (totals.shipping ? money(totals.shipping) : 'Free') : '—'}</dd></div>
            {!!totals?.tax && !totals.taxInclusive && <div className="flex justify-between"><dt className="text-mist">{totals.taxLabel}</dt><dd className="text-forest">{money(totals.tax)}</dd></div>}
            <div className="flex justify-between border-t border-line pt-3 text-base"><dt className="font-semibold text-forest">Total</dt><dd className="font-semibold text-forest">{totals ? money(totals.total) : '—'}</dd></div>
            {!!totals?.tax && totals.taxInclusive && <p className="text-xs text-mist">Includes {money(totals.tax)} {totals.taxLabel}</p>}
          </dl>

          <Button type="submit" size="lg" block loading={placing} disabled={!totals || quoting || cart.has_issues || !!codBlocked || !payments.length || store?.settings.maintenance.enabled}>
            <Icon name="lock" className="h-4 w-4" />Place order{totals ? ` · ${money(totals.total)}` : ''}
          </Button>
          {cart.has_issues && <p className="text-center text-xs text-clay-dark">Resolve the highlighted items in your <Link to="/cart" className="underline">bag</Link> first.</p>}
          <p className="text-center text-xs text-mist">By placing your order you agree to our <Link to="/pages/terms" className="underline">terms</Link>. We never store card details.</p>
        </aside>
      </form>
    </Container>
  );
}
