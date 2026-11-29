import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { storeApi } from '../../api/store';
import { ApiError } from '../../api/client';
import { Icon } from '../ui/Icon';
import { Logo } from './Logo';
import { Spinner } from '../ui';

export function NewsletterForm({ source = 'footer', tone = 'dark' }: { source?: string; tone?: 'dark' | 'light' }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'done' | 'error'; message?: string }>({ status: 'idle' });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { setState({ status: 'error', message: 'Enter a valid email address.' }); return; }
    setState({ status: 'loading' });
    try {
      const r = await storeApi.newsletter(email.trim(), source);
      setState({ status: 'done', message: r.message });
      setEmail('');
    } catch (err) {
      setState({ status: 'error', message: err instanceof ApiError ? err.fields.email || err.message : 'Please try again.' });
    }
  };
  const dark = tone === 'dark';
  return (
    <form onSubmit={submit} noValidate className="w-full">
      <label htmlFor={`nl-${source}`} className="sr-only">Email address</label>
      <div className={`flex h-12 items-center rounded-full p-1 ${dark ? 'bg-white/10 ring-1 ring-white/20' : 'bg-white ring-1 ring-forest/20'}`}>
        <input id={`nl-${source}`} type="email" value={email} onChange={(e) => { setEmail(e.target.value); if (state.status === 'error') setState({ status: 'idle' }); }}
          placeholder="Enter your email address" autoComplete="email" aria-invalid={state.status === 'error' || undefined}
          className={`h-full min-w-0 flex-1 bg-transparent px-4 text-sm focus:outline-none ${dark ? 'text-white placeholder:text-white/50' : 'text-charcoal placeholder:text-mist/70'}`} />
        <button type="submit" disabled={state.status === 'loading'} className="inline-flex h-full items-center gap-2 rounded-full bg-pink px-6 text-sm font-semibold uppercase tracking-wide text-white hover:bg-pink-dark">
          {state.status === 'loading' ? <Spinner className="h-4 w-4" /> : 'Subscribe'}
        </button>
      </div>
      {state.message && <p className={`mt-2 text-[13px] ${state.status === 'error' ? (dark ? 'text-pink-light' : 'text-pink-dark') : dark ? 'text-white/80' : 'text-okgreen'}`} role={state.status === 'error' ? 'alert' : 'status'}>{state.message}</p>}
    </form>
  );
}

export function Footer() {
  const { store } = useStore();
  const f = store?.footer;
  const s = store?.settings.store;
  return (
    <footer className="mt-16 bg-black text-white">
      <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_2.2fr]">
          <div className="max-w-sm">
            <Logo tone="ivory" />
            {f?.blurb && <p className="mt-5 text-sm leading-relaxed text-white/70">{f.blurb}</p>}
            <div className="mt-6 flex gap-2">
              {(f?.socials || []).map((so) => (
                <a key={so.network} href={so.href} target="_blank" rel="noopener noreferrer" className="grid h-9 w-9 place-items-center rounded-full bg-white/10 hover:bg-pink" aria-label={so.network}>
                  <Icon name={so.network} className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {(f?.columns || []).map((col) => (
              <div key={col.title}>
                <p className="mb-4 text-[13px] font-semibold uppercase tracking-[0.14em] text-white">{col.title}</p>
                <ul className="space-y-2.5">{col.links.map((l) => <li key={l.href + l.label}><Link to={l.href} className="text-sm text-white/70 hover:text-pink-light">{l.label}</Link></li>)}</ul>
              </div>
            ))}
            {s && (
              <div className="col-span-2 sm:col-span-1">
                <p className="mb-4 text-[13px] font-semibold uppercase tracking-[0.14em] text-white">Contact</p>
                <address className="space-y-2.5 text-sm not-italic text-white/70">
                  <a href={`mailto:${s.email}`} className="flex items-start gap-2 hover:text-pink-light"><Icon name="mail" className="mt-0.5 h-4 w-4 shrink-0" />{s.email}</a>
                  {s.phone && <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="flex items-start gap-2 hover:text-pink-light"><Icon name="phone" className="mt-0.5 h-4 w-4 shrink-0" />{s.phone}</a>}
                  {s.address && <p className="flex items-start gap-2"><Icon name="pin" className="mt-0.5 h-4 w-4 shrink-0" />{s.address}</p>}
                  {s.support_hours && <p className="pl-6 text-white/50">{s.support_hours}</p>}
                </address>
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 grid items-center gap-6 rounded-2xl bg-white/5 p-6 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="text-lg font-semibold">{store?.newsletter?.title || 'Subscribe to our newsletter'}</p>
            <p className="mt-1 text-sm text-white/60">By subscribing you agree to our <Link to="/pages/terms" className="underline">Terms &amp; Conditions</Link> and <Link to="/pages/privacy" className="underline">Privacy Policy</Link>.</p>
          </div>
          <NewsletterForm />
        </div>

        <div className="mt-10 flex flex-col-reverse items-start justify-between gap-4 border-t border-white/10 pt-6 text-xs text-white/50 sm:flex-row sm:items-center">
          <p>{f?.legal || `© ${s?.name || 'Qirevane'}`}</p>
          <p className="flex flex-wrap gap-2">{['UPI', 'Visa', 'Mastercard', 'RuPay', 'Net Banking', 'COD'].map((m) => <span key={m} className="rounded border border-white/15 px-2 py-0.5">{m}</span>)}</p>
        </div>
      </div>
    </footer>
  );
}

/** Floating WhatsApp chat button (right) and back-to-top button (left). */
export function FloatingButtons() {
  const { store } = useStore();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  // Only shown once a WhatsApp number is set in Admin → Settings.
  const digits = (store?.settings.store.whatsapp || '').replace(/\D/g, '');
  return (
    <>
      {show && (
        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="fixed bottom-5 left-5 z-30 grid h-12 w-12 animate-fade-in place-items-center rounded-full bg-black text-white shadow-soft hover:bg-pink" aria-label="Back to top">
          <Icon name="arrow-up" className="h-5 w-5" />
        </button>
      )}
      {digits.length >= 10 && (
        <a href={`https://wa.me/${digits}?text=${encodeURIComponent('Hi! I have a question about your products.')}`} target="_blank" rel="noopener noreferrer"
          className="fixed bottom-5 right-5 z-30 grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-white shadow-soft transition hover:scale-105" aria-label="Chat with us on WhatsApp">
          <Icon name="whatsapp" className="h-8 w-8" />
        </a>
      )}
    </>
  );
}
