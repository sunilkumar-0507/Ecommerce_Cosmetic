import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/layout/Logo';
import { Icon } from '../components/ui/Icon';
import { Button, Spinner } from '../components/ui';
import { cx } from '../lib/format';
import { useSeo } from '../lib/seo';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import ProductForm from './pages/ProductForm';
import Categories from './pages/Categories';
import Inventory from './pages/Inventory';
import { Orders, OrderDetail } from './pages/Orders';
import { Customers, CustomerDetail } from './pages/Customers';
import Coupons from './pages/Coupons';
import Reviews from './pages/Reviews';
import Content from './pages/Content';
import Settings from './pages/Settings';
import Staff from './pages/Staff';
import Audit from './pages/Audit';
import { Banners, Blog, Enquiries, Ingredients, SalesReportPage } from './pages/Merch';

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: 'grid', perm: 'dashboard.read', end: true },
  { to: '/admin/sales', label: 'Sales report', icon: 'percent', perm: 'dashboard.read' },
  { to: '/admin/orders', label: 'Orders', icon: 'box', perm: 'orders.read' },
  { to: '/admin/products', label: 'Products', icon: 'tag', perm: 'products.read' },
  { to: '/admin/combos', label: 'Combos', icon: 'gift', perm: 'products.read' },
  { to: '/admin/banners', label: 'Offer banners', icon: 'layers', perm: 'content.write' },
  { to: '/admin/ingredients', label: 'Ingredients', icon: 'leaf', perm: 'products.read' },
  { to: '/admin/categories', label: 'Categories', icon: 'layers', perm: 'products.read' },
  { to: '/admin/inventory', label: 'Inventory', icon: 'inventory', perm: 'products.read' },
  { to: '/admin/customers', label: 'Customers', icon: 'users', perm: 'customers.read' },
  { to: '/admin/coupons', label: 'Discounts', icon: 'percent', perm: 'coupons.write' },
  { to: '/admin/reviews', label: 'Reviews', icon: 'message', perm: 'reviews.moderate' },
  { to: '/admin/content', label: 'Content', icon: 'file', perm: 'content.write' },
  { to: '/admin/blog', label: 'Blog', icon: 'edit', perm: 'content.write' },
  { to: '/admin/enquiries', label: 'Enquiries', icon: 'mail', perm: 'customers.read' },
  { to: '/admin/settings', label: 'Settings', icon: 'settings', perm: 'settings.write' },
  { to: '/admin/staff', label: 'Staff & roles', icon: 'shield', perm: 'users.manage' },
  { to: '/admin/audit', label: 'Audit log', icon: 'log', perm: 'audit.read' },
];

const ROLE_LABEL: Record<string, string> = { super_admin: 'Super Admin', product_manager: 'Product Manager', order_manager: 'Order Manager', content_manager: 'Content Manager' };

function Guard({ perm, children }: { perm: string; children: React.ReactNode }) {
  const { can } = useAuth();
  if (!can(perm)) return <div className="rounded-2xl border border-line bg-white p-10 text-center"><Icon name="lock" className="mx-auto h-6 w-6 text-mist" /><p className="mt-3 font-semibold text-forest">You don’t have access to this area.</p><p className="mt-1 text-sm text-mist">Ask a Super Admin if you need this permission ({perm}).</p></div>;
  return <>{children}</>;
}

export default function AdminApp() {
  const { user, ready, can, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => setOpen(false), [loc.pathname]);
  useSeo({ title: 'Admin', noindex: true });

  if (!ready) return <div className="grid min-h-screen place-items-center"><Spinner className="h-8 w-8 text-forest" /></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!user.is_staff) return <div className="grid min-h-screen place-items-center p-6 text-center"><div><p className="font-serif text-2xl text-forest">Staff access only</p><p className="mt-2 text-sm text-mist">This area is for store staff.</p><Link to="/" className="mt-6 inline-block font-semibold text-forest underline">Back to the store</Link></div></div>;

  const items = NAV.filter((n) => can(n.perm));
  const sidebar = (
    <nav className="flex flex-col gap-0.5 p-3" aria-label="Admin">
      {items.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }: { isActive: boolean }) => cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition', isActive ? 'bg-pink text-white' : 'text-forest/80 hover:bg-forest/5 hover:text-forest')}>
          <Icon name={n.icon} className="h-[18px] w-[18px]" />{n.label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F6F6F8]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-ivory lg:flex">
        <div className="flex h-16 items-center border-b border-line px-5"><Logo to="/admin" suffix="Admin" compact /></div>
        <div className="flex-1 overflow-y-auto">{sidebar}</div>
        <a href="/" target="_blank" rel="noopener" className="m-3 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-mist hover:bg-forest/5 hover:text-forest"><Icon name="external" className="h-4 w-4" />View storefront</a>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <div className="absolute inset-0 bg-forest-ink/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 animate-fade-in overflow-y-auto bg-ivory">
            <div className="flex h-16 items-center justify-between border-b border-line px-5"><Logo to="/admin" suffix="Admin" compact /><button onClick={() => setOpen(false)} aria-label="Close navigation" className="grid h-9 w-9 place-items-center rounded-full hover:bg-forest/5"><Icon name="close" /></button></div>
            {sidebar}
          </div>
        </div>
      )}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-ivory/90 px-4 backdrop-blur sm:px-6">
          <button className="grid h-10 w-10 place-items-center rounded-full hover:bg-forest/5 lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
          <div className="lg:hidden"><Logo to="/admin" /></div>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block"><p className="text-sm font-semibold text-forest">{user.first_name} {user.last_name}</p><p className="text-xs text-mist">{user.roles.map((r) => ROLE_LABEL[r] || r).join(', ')}</p></div>
            <Button variant="ghost" size="sm" onClick={async () => { await logout(); nav('/login'); }}><Icon name="logout" className="h-4 w-4" /><span className="hidden sm:inline">Sign out</span></Button>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
          <Routes>
            <Route index element={can('dashboard.read') ? <Dashboard /> : <Navigate to={items[0]?.to || '/'} replace />} />
            <Route path="products" element={<Guard perm="products.read"><Products /></Guard>} />
            <Route path="combos" element={<Guard perm="products.read"><Products key="combos" kind="combo" /></Guard>} />
            <Route path="sales" element={<Guard perm="dashboard.read"><SalesReportPage /></Guard>} />
            <Route path="banners" element={<Guard perm="content.write"><Banners /></Guard>} />
            <Route path="ingredients" element={<Guard perm="products.read"><Ingredients /></Guard>} />
            <Route path="blog" element={<Guard perm="content.write"><Blog /></Guard>} />
            <Route path="enquiries" element={<Guard perm="customers.read"><Enquiries /></Guard>} />
            <Route path="products/new" element={<Guard perm="products.write"><ProductForm /></Guard>} />
            <Route path="products/:id" element={<Guard perm="products.read"><ProductForm /></Guard>} />
            <Route path="categories" element={<Guard perm="products.read"><Categories /></Guard>} />
            <Route path="inventory" element={<Guard perm="products.read"><Inventory /></Guard>} />
            <Route path="orders" element={<Guard perm="orders.read"><Orders /></Guard>} />
            <Route path="orders/:id" element={<Guard perm="orders.read"><OrderDetail /></Guard>} />
            <Route path="customers" element={<Guard perm="customers.read"><Customers /></Guard>} />
            <Route path="customers/:id" element={<Guard perm="customers.read"><CustomerDetail /></Guard>} />
            <Route path="coupons" element={<Guard perm="coupons.write"><Coupons /></Guard>} />
            <Route path="reviews" element={<Guard perm="reviews.moderate"><Reviews /></Guard>} />
            <Route path="content" element={<Guard perm="content.write"><Content /></Guard>} />
            <Route path="settings" element={<Guard perm="settings.write"><Settings /></Guard>} />
            <Route path="staff" element={<Guard perm="users.manage"><Staff /></Guard>} />
            <Route path="audit" element={<Guard perm="audit.read"><Audit /></Guard>} />
            <Route path="*" element={<p className="text-mist">Page not found.</p>} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
