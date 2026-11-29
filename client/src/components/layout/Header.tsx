import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../ui/Icon';
import { Drawer } from '../ui';
import { Logo } from './Logo';
import { useStore } from '../../context/StoreContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';
import { storeApi } from '../../api/store';
import { cx, money } from '../../lib/format';

/** Black strip above the header: first message on the left, second on the right (rotates on mobile). */
export function AnnouncementBar() {
  const { store } = useStore();
  const msgs = store?.announcement?.enabled ? store.announcement.messages : [];
  const [i, setI] = useState(0);
  useEffect(() => {
    if (msgs.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % msgs.length), 4500);
    return () => clearInterval(t);
  }, [msgs.length]);
  if (store?.settings.maintenance.enabled && store.settings.maintenance.message) {
    return <div className="bg-pink px-4 py-2 text-center text-[13px] font-medium text-white">{store.settings.maintenance.message}</div>;
  }
  if (!msgs.length) return null;
  const item = (m: { text: string; href: string }) => (m.href ? <Link to={m.href} className="truncate hover:underline">{m.text}</Link> : <span className="truncate">{m.text}</span>);
  return (
    <div className="bg-black text-white">
      <div className="mx-auto flex h-9 max-w-[1200px] items-center justify-center px-4 text-[12px] font-semibold sm:text-[13px] md:justify-between">
        <span className="hidden md:block">{item(msgs[0])}</span>
        {msgs[1] && <span className="hidden md:block">{item(msgs[1])}</span>}
        <span className="md:hidden">{item(msgs[i % msgs.length])}</span>
      </div>
    </div>
  );
}

const PLACEHOLDERS = ['Face Wash', 'Vitamin C Serum', 'Hair Combo', 'Body Lotion', 'Shampoo'];

function SearchBox({ onDone, autoFocus }: { onDone?: () => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Awaited<ReturnType<typeof storeApi.suggest>>['items']>([]);
  const [open, setOpen] = useState(false);
  const [ph, setPh] = useState(0);
  const nav = useNavigate();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { const t = setInterval(() => setPh((x) => (x + 1) % PLACEHOLDERS.length), 2800); return () => clearInterval(t); }, []);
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
    nav(`/all-products?q=${encodeURIComponent(q.trim())}`);
    onDone?.();
  };

  return (
    <div ref={boxRef} className="relative w-full">
      <form onSubmit={submit} role="search">
        <label htmlFor="site-search" className="sr-only">Search products</label>
        <Icon name="search" className="pointer-events-none absolute left-5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-forest/70" />
        <input id="site-search" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => items.length && setOpen(true)} autoFocus={autoFocus}
          placeholder={`Search for ‘${PLACEHOLDERS[ph]}’…`} autoComplete="off"
          className="h-12 w-full rounded-full border border-forest/20 bg-white pl-12 pr-5 text-[15px] placeholder:text-mist/80 focus:border-forest focus:outline-none focus:ring-2 focus:ring-pink/20" />
      </form>
      {open && items.length > 0 && (
        <div className="absolute left-0 right-0 top-14 z-50 overflow-hidden rounded-2xl border border-line bg-white shadow-soft">
          <ul>
            {items.map((s) => (
              <li key={s.slug}>
                <Link to={`/products/${s.slug}`} onClick={() => { setOpen(false); setQ(''); onDone?.(); }} className="flex items-center gap-3 px-4 py-2.5 hover:bg-pink-wash">
                  {s.image && <img src={s.image.url} alt="" className="h-11 w-10 rounded-md object-cover" />}
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-forest">{s.name}</span><span className="text-xs text-mist">{s.category}</span></span>
                  <span className="text-sm font-semibold text-forest">{money(s.price)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <button onClick={submit} className="w-full border-t border-line px-4 py-2.5 text-left text-sm font-semibold text-pink hover:bg-pink-wash">See all results for “{q}”</button>
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const item = 'block px-4 py-2.5 text-sm text-forest hover:bg-pink-wash';
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((v) => !v)} className="flex h-10 items-center gap-1.5 rounded-full px-2 text-[15px] font-medium text-forest hover:bg-forest/5" aria-haspopup="menu" aria-expanded={open}>
        <Icon name="user" className="h-5 w-5" filled /><span className="hidden lg:inline">{user ? user.first_name : 'Login'}</span><Icon name="chevron-down" className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-50 w-56 animate-fade-in overflow-hidden rounded-xl border border-line bg-white py-1 shadow-soft">
          {user ? (
            <>
              <p className="border-b border-line px-4 py-2.5 text-xs text-mist">Signed in as<br /><span className="font-semibold text-forest">{user.email}</span></p>
              {user.is_staff && <Link to="/admin" className={item}>Admin dashboard</Link>}
              <Link to="/account" className={item}>My Orders</Link>
              <Link to="/account/profile" className={item}>My Account</Link>
            </>
          ) : <Link to="/login" className={cx(item, 'font-semibold')}>Login / Register</Link>}
          <Link to="/wishlist" className={item}>My Wishlist</Link>
          <Link to="/contact-us" className={item}>Contact Us</Link>
          <Link to="/distributor" className={item}>Become a Distributor</Link>
          <Link to="/contact-us" className={item}>Help &amp; Support</Link>
          {user && <button onClick={() => logout()} className={cx(item, 'w-full border-t border-line text-left')}>Sign out</button>}
        </div>
      )}
    </div>
  );
}

interface NavItem { label: string; to: string; children?: { label: string; to: string }[]; end?: boolean }

export function Header() {
  const { store } = useStore();
  const { cart, setOpen } = useCart();
  const { user } = useAuth();
  const wishlist = useWishlist();
  const [menu, setMenu] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const loc = useLocation();
  useEffect(() => { setMenu(false); setHovered(null); }, [loc.pathname, loc.search]);

  const nav: NavItem[] = [
    { label: 'Home', to: '/', end: true },
    { label: 'Combos', to: '/combos', children: (store?.nav?.combos || []).map((c) => ({ label: c.name, to: `/products/${c.slug}` })) },
    { label: 'Offers', to: '/offers' },
    { label: 'Ingredient', to: '/ingredients', children: (store?.nav?.ingredients || []).map((i) => ({ label: i.name, to: `/ingredients/${i.slug}` })) },
    { label: 'New Launches', to: '/new-launches' },
    { label: 'All Products', to: '/all-products' },
    { label: 'Blog', to: '/blog' },
  ];
  const navLink = ({ isActive }: { isActive: boolean }) => cx('block py-4 text-[14px] font-medium uppercase tracking-wide transition hover:text-pink', isActive ? 'text-pink-nav' : 'text-forest');
  const count = (n: number) => n > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-pink px-1 text-[10px] font-bold text-white">{n}</span>;

  return (
    <header className="sticky top-0 z-40 bg-white shadow-[0_6px_14px_-10px_rgba(0,0,0,.18)]">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="flex h-[72px] items-center gap-3 lg:h-[100px] lg:gap-6">
          <button className="-ml-2 grid h-10 w-10 place-items-center rounded-full text-forest hover:bg-forest/5 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <Logo className="shrink-0" compact={false} />
          <div className="ml-auto hidden w-full max-w-[580px] lg:block"><SearchBox /></div>
          <div className="ml-auto flex items-center gap-1 sm:gap-2 lg:ml-0">
            <Link to="/wishlist" className="relative grid h-10 w-10 place-items-center rounded-full text-forest hover:bg-forest/5" aria-label={`Wishlist, ${wishlist.ids.length} items`}>
              <Icon name="heart" className="h-[22px] w-[22px]" />{count(wishlist.ids.length)}
            </Link>
            <button className="relative grid h-10 w-10 place-items-center rounded-full text-forest hover:bg-forest/5" onClick={() => setOpen(true)} aria-label={`Open cart, ${cart.item_count} items`}>
              <Icon name="cart" className="h-[22px] w-[22px]" />{count(cart.item_count)}
            </button>
            <AccountMenu />
            <Link to="/made-safe" className="hidden whitespace-nowrap px-2 text-[15px] font-medium text-forest hover:text-pink xl:block">Made Safe</Link>
          </div>
        </div>
        <div className="pb-3 lg:hidden"><SearchBox /></div>

        <nav className="hidden items-center justify-center gap-6 border-t border-line lg:flex" aria-label="Main" onMouseLeave={() => setHovered(null)}>
          {nav.map((n) => (
            <div key={n.label} className="relative" onMouseEnter={() => setHovered(n.label)}>
              <NavLink to={n.to} end={n.end} className={navLink} aria-haspopup={n.children?.length ? true : undefined} aria-expanded={n.children?.length ? hovered === n.label : undefined} onFocus={() => setHovered(n.label)}>{n.label}</NavLink>
              {!!n.children?.length && hovered === n.label && (
                <div className="absolute left-1/2 top-full z-50 w-64 -translate-x-1/2">
                  <div className="animate-fade-in overflow-hidden rounded-b-xl border border-t-2 border-line border-t-pink bg-white py-2 shadow-soft">
                    {n.children.map((ch) => <Link key={ch.to} to={ch.to} className="block px-4 py-2 text-[13px] font-medium uppercase tracking-wide text-forest hover:bg-pink-wash hover:text-pink">{ch.label}</Link>)}
                    <Link to={n.to} className="mt-1 block border-t border-line px-4 pt-2.5 text-[13px] font-semibold text-pink">View all →</Link>
                  </div>
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>

      <Drawer open={menu} onClose={() => setMenu(false)} title="Menu" side="left">
        <nav className="flex flex-col px-5 py-2" aria-label="Mobile">
          {nav.map((n) => n.children?.length ? (
            <details key={n.label} className="group border-b border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 text-[15px] font-semibold uppercase tracking-wide text-forest">
                {n.label}<Icon name="chevron-down" className="h-4 w-4 transition group-open:rotate-180" />
              </summary>
              <div className="pb-3 pl-1">
                <Link to={n.to} className="block py-2 text-sm font-semibold text-pink">All {n.label.toLowerCase()}</Link>
                {n.children.map((ch) => <Link key={ch.to} to={ch.to} className="block py-2 text-sm text-forest">{ch.label}</Link>)}
              </div>
            </details>
          ) : <Link key={n.label} to={n.to} className="border-b border-line py-3.5 text-[15px] font-semibold uppercase tracking-wide text-forest">{n.label}</Link>)}
          <Link to="/best-sellers" className="border-b border-line py-3.5 text-[15px] font-semibold uppercase tracking-wide text-forest">Best Sellers</Link>
          <Link to="/made-safe" className="border-b border-line py-3.5 text-[15px] font-semibold uppercase tracking-wide text-forest">Made Safe</Link>
          <Link to="/contact-us" className="border-b border-line py-3.5 text-sm text-forest">Contact Us</Link>
          <Link to="/distributor" className="border-b border-line py-3.5 text-sm text-forest">Become a Distributor</Link>
          <Link to={user ? '/account' : '/login'} className="py-3.5 text-sm font-semibold text-pink">{user ? `Hi, ${user.first_name} — My account` : 'Login / Register'}</Link>
        </nav>
      </Drawer>
    </header>
  );
}
