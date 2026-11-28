import { useState } from 'react';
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
      <div className={`flex h-12 items-center rounded-full p-1 ${dark ? 'bg-ivory/10 ring-1 ring-ivory/20' : 'bg-white ring-1 ring-line'}`}>
        <input id={`nl-${source}`} type="email" value={email} onChange={(e) => { setEmail(e.target.value); if (state.status === 'error') setState({ status: 'idle' }); }}
          placeholder="Your email address" autoComplete="email" aria-invalid={state.status === 'error' || undefined}
          className={`h-full min-w-0 flex-1 bg-transparent px-4 text-sm focus:outline-none ${dark ? 'text-ivory placeholder:text-ivory/50' : 'text-charcoal placeholder:text-mist/70'}`} />
        <button type="submit" disabled={state.status === 'loading'} className={`inline-flex h-full items-center gap-2 rounded-full px-5 text-sm font-semibold ${dark ? 'bg-ivory text-forest hover:bg-white' : 'bg-forest text-ivory hover:bg-forest-soft'}`}>
          {state.status === 'loading' ? <Spinner className="h-4 w-4" /> : 'Subscribe'}
        </button>
      </div>
      {state.message && <p className={`mt-2 text-[13px] ${state.status === 'error' ? (dark ? 'text-clay-soft' : 'text-clay-dark') : dark ? 'text-sage' : 'text-moss'}`} role={state.status === 'error' ? 'alert' : 'status'}>{state.message}</p>}
    </form>
  );
}

export function Footer() {
  const { store } = useStore();
  const f = store?.footer;
  const s = store?.settings.store;
  return (
    <footer className="mt-24 bg-forest text-ivory">
      <div className="mx-auto max-w-site px-4 py-16 sm:px-6 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div className="max-w-sm">
            <Logo tone="ivory" />
            {f?.blurb && <p className="mt-5 text-sm leading-relaxed text-ivory/70">{f.blurb}</p>}
            <div className="mt-8">
              <p className="font-serif text-xl">{store?.newsletter?.title || 'Stay in touch'}</p>
              {store?.newsletter?.body && <p className="mb-4 mt-1 text-sm text-ivory/70">{store.newsletter.body}</p>}
              <NewsletterForm />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {(f?.columns || []).map((col) => (
              <div key={col.title}>
                <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.2em] text-sage">{col.title}</p>
                <ul className="space-y-2.5">{col.links.map((l) => <li key={l.href + l.label}><Link to={l.href} className="text-sm text-ivory/80 hover:text-white">{l.label}</Link></li>)}</ul>
              </div>
            ))}
            {s && (
              <div className="col-span-2 sm:col-span-1">
                <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.2em] text-sage">Contact</p>
                <address className="space-y-2.5 text-sm not-italic text-ivory/80">
                  <a href={`mailto:${s.email}`} className="block hover:text-white">{s.email}</a>
                  {s.phone && <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="block hover:text-white">{s.phone}</a>}
                  {s.support_hours && <p>{s.support_hours}</p>}
                  {s.address && <p className="text-ivory/60">{s.address}</p>}
                </address>
              </div>
            )}
          </div>
        </div>
        <div className="mt-14 flex flex-col-reverse items-start justify-between gap-6 border-t border-ivory/15 pt-8 sm:flex-row sm:items-center">
          <p className="text-xs text-ivory/60">{f?.legal || `© ${s?.name || 'Qirevane'}`}</p>
          <div className="flex gap-2">
            {(f?.socials || []).map((so) => (
              <a key={so.network} href={so.href} target="_blank" rel="noopener noreferrer" className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-ivory/20 hover:bg-ivory/10" aria-label={so.network}>
                <Icon name={so.network} className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
