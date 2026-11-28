import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../ui/Icon';
import { Drawer } from '../ui';
import { Logo } from './Logo';
import { useStore } from '../../context/StoreContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { storeApi } from '../../api/store';
import { cx, money } from '../../lib/format';

export function AnnouncementBar() {
  const { store } = useStore();
  const msgs = store?.announcement?.enabled ? store.announcement.messages : [];
  const [i, setI] = useState(0);
  useEffect(() => {
    if (msgs.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % msgs.length), 5000);
    return () => clearInterval(t);
  }, [msgs.length]);
  if (store?.settings.maintenance.enabled && store.settings.maintenance.message) {
    return <div className="bg-clay px-4 py-2 text-center text-[13px] font-medium text-white">{store.settings.maintenance.message}</div>;
  }
  if (!msgs.length) return null;
  const m = msgs[i % msgs.length];
  return (
    <div className="bg-forest text-ivory">
      <div className="mx-auto flex h-9 max-w-site items-center justify-center px-4 text-center text-[12.5px] tracking-wide">
        {m.href ? <Link to={m.href} className="truncate hover:underline">{m.text}</Link> : <span className="truncate">{m.text}</span>}
      </div>
    </div>
  );
}

function SearchBox({ onDone, autoFocus }: { onDone?: () => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Awaited<ReturnType<typeof storeApi.suggest>>['items']>([]);
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) { setItems([]); return; }
    const t = setTimeout(() => storeApi.suggest(q.trim()).then((r) => { setItems(r.items); setOpen(true); }).catch(() => setItems([])), 220);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setOpen(false);
    nav(`/shop?q=${encodeURIComponent(q.trim())}`);
    onDone?.();
  };

  return (
    <div ref={boxRef} className="relative w-full">
      <form onSubmit={submit} role="search">
        <label htmlFor="site-search" className="sr-only">Search products</label>
        <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-mist" />
        <input id="site-search" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => items.length && setOpen(true)} autoFocus={autoFocus}
          placeholder="Search cleansers, serums, scalp care…" autoComplete="off"
          className="h-11 w-full rounded-full border border-line bg-white/70 pl-11 pr-4 text-sm placeholder:text-mist/70 focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15" />
      </form>
      {open && items.length > 0 && (
        <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl border border-line bg-ivory-card shadow-soft">
          <ul>
            {items.map((s) => (
              <li key={s.slug}>
                <Link to={`/products/${s.slug}`} onClick={() => { setOpen(false); setQ(''); onDone?.(); }} className="flex items-center gap-3 px-4 py-2.5 hover:bg-sage-wash">
                  {s.image && <img src={s.image.url} alt="" className="h-11 w-10 rounded-md object-cover" />}
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-forest">{s.name}</span><span className="text-xs text-mist">{s.category}</span></span>
                  <span className="text-sm font-semibold text-forest">{money(s.price)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <button onClick={submit} className="w-full border-t border-line px-4 py-2.5 text-left text-sm font-semibold text-moss hover:bg-sage-wash">See all results for “{q}”</button>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const { store } = useStore();
  const { cart, setOpen } = useCart();
  const { user } = useAuth();
  const [menu, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const loc = useLocation();
  useEffect(() => { setMenu(false); setSearchOpen(false); setHovered(null); }, [loc.pathname, loc.search]);

  const cats = store?.categories || [];
  const navLink = ({ isActive }: { isActive: boolean }) => cx('relative py-2 text-[14px] font-medium transition hover:text-moss', isActive ? 'text-forest after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:bg-forest' : 'text-forest/85');

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-ivory/90 backdrop-blur supports-[backdrop-filter]:bg-ivory/80">
      <div className="mx-auto flex h-16 max-w-site items-center gap-4 px-4 sm:px-6 lg:h-[72px] lg:px-10">
        <button className="-ml-2 grid h-10 w-10 place-items-center rounded-full text-forest hover:bg-forest/5 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" /></button>
        <Logo className="shrink-0" />

        <nav className="ml-8 hidden items-center gap-7 lg:flex" aria-label="Main" onMouseLeave={() => setHovered(null)}>
          <NavLink to="/shop" end className={navLink}>Shop all</NavLink>
          {cats.map((c) => (
            <div key={c.id} className="relative" onMouseEnter={() => setHovered(c.slug)}>
              <NavLink to={`/collections/${c.slug}`} className={navLink} aria-haspopup={c.children.length > 0 || undefined} aria-expanded={c.children.length > 0 ? hovered === c.slug : undefined} onFocus={() => setHovered(c.slug)}>{c.name}</NavLink>
              {c.children.length > 0 && hovered === c.slug && (
                <div className="absolute left-1/2 top-full z-50 w-60 -translate-x-1/2 pt-3">
                  <div className="animate-fade-in rounded-2xl border border-line bg-ivory-card p-2 shadow-soft">
                    {c.children.map((ch) => <Link key={ch.id} to={`/collections/${ch.slug}`} className="block rounded-xl px-3 py-2 text-sm text-forest hover:bg-sage-wash">{ch.name}</Link>)}
                    <Link to={`/collections/${c.slug}`} className="mt-1 block rounded-xl px-3 py-2 text-sm font-semibold text-moss hover:bg-sage-wash">All {c.name.toLowerCase()} →</Link>
                  </div>
                </div>
              )}
            </div>
          ))}
          <NavLink to="/build-your-routine" className={navLink}>Routine builder</NavLink>
        </nav>

        <div className="ml-auto hidden w-full max-w-[300px] xl:block"><SearchBox /></div>

        <div className="ml-auto flex items-center gap-1 xl:ml-2">
          <button className="grid h-10 w-10 place-items-center rounded-full text-forest hover:bg-forest/5 xl:hidden" onClick={() => setSearchOpen((v) => !v)} aria-label="Search" aria-expanded={searchOpen}><Icon name="search" /></button>
          <Link to={user ? (user.is_staff ? '/admin' : '/account') : '/login'} className="grid h-10 w-10 place-items-center rounded-full text-forest hover:bg-forest/5" aria-label={user ? 'Your account' : 'Sign in'}><Icon name="user" /></Link>
          <button className="relative grid h-10 w-10 place-items-center rounded-full text-forest hover:bg-forest/5" onClick={() => setOpen(true)} aria-label={`Open bag, ${cart.item_count} items`}>
            <Icon name="bag" />
            {cart.item_count > 0 && <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-clay px-1 text-[10px] font-bold text-white">{cart.item_count}</span>}
          </button>
        </div>
      </div>
      {searchOpen && <div className="border-t border-line px-4 py-3 xl:hidden"><SearchBox autoFocus onDone={() => setSearchOpen(false)} /></div>}

      <Drawer open={menu} onClose={() => setMenu(false)} title="Menu" side="left">
        <nav className="flex flex-col px-5 py-4" aria-label="Mobile">
          <Link to="/shop" className="border-b border-line py-3.5 font-serif text-lg text-forest">Shop all</Link>
          {cats.map((c) => (
            <details key={c.id} className="group border-b border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 font-serif text-lg text-forest">
                {c.name}{c.children.length > 0 && <Icon name="chevron-down" className="h-4 w-4 transition group-open:rotate-180" />}
              </summary>
              <div className="pb-3 pl-1">
                <Link to={`/collections/${c.slug}`} className="block py-2 text-sm font-semibold text-moss">All {c.name.toLowerCase()}</Link>
                {c.children.map((ch) => <Link key={ch.id} to={`/collections/${ch.slug}`} className="block py-2 text-sm text-forest">{ch.name}</Link>)}
              </div>
            </details>
          ))}
          <Link to="/build-your-routine" className="border-b border-line py-3.5 font-serif text-lg text-forest">Build your routine</Link>
          <Link to="/find-your-products" className="border-b border-line py-3.5 font-serif text-lg text-forest">Find your products</Link>
          <Link to={user ? '/account' : '/login'} className="py-3.5 text-sm font-semibold text-forest">{user ? `Hi, ${user.first_name}` : 'Sign in / Create account'}</Link>
        </nav>
      </Drawer>
    </header>
  );
}
