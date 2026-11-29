import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { StoreProvider } from './context/StoreContext';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { AnnouncementBar, Header } from './components/layout/Header';
import { Footer, FloatingButtons } from './components/layout/Footer';
import { CartDrawer } from './components/layout/CartDrawer';
import { Spinner } from './components/ui';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderConfirmation from './pages/OrderConfirmation';
import FindProducts from './pages/FindProducts';
import RoutineBuilder from './pages/RoutineBuilder';
import { Login, Register } from './pages/Auth';
import { PolicyPage, NotFound } from './pages/Misc';
import { BlogList, BlogPostPage, ContactPage, DistributorPage, IngredientsPage, WishlistPage } from './pages/Discover';
import { AccountLayout, AddressesPage, OrderDetailPage, OrdersPage, ProfilePage, ReviewsPage } from './pages/account/Account';

const AdminApp = lazy(() => import('./admin/AdminApp'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function StoreLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-black focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <AnnouncementBar />
      <Header />
      <main id="main" className="flex-1"><Outlet /></main>
      <Footer />
      <FloatingButtons />
      <CartDrawer />
    </div>
  );
}

const Loading = () => <div className="grid min-h-screen place-items-center text-forest"><Spinner className="h-8 w-8" /></div>;

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <StoreProvider>
          <AuthProvider>
            <CartProvider>
              <WishlistProvider>
              <ScrollToTop />
              <Routes>
                <Route path="/admin/*" element={<Suspense fallback={<Loading />}><AdminApp /></Suspense>} />
                <Route element={<StoreLayout />}>
                  <Route index element={<Home />} />
                  <Route path="shop" element={<Shop preset="all" />} />
                  <Route path="all-products" element={<Shop preset="all" />} />
                  <Route path="combos" element={<Shop preset="combos" />} />
                  <Route path="offers" element={<Shop preset="offers" />} />
                  <Route path="new-launches" element={<Shop preset="new" />} />
                  <Route path="best-sellers" element={<Shop preset="bestsellers" />} />
                  <Route path="collections/:slug" element={<Shop key="category" preset="category" />} />
                  <Route path="ingredients" element={<IngredientsPage />} />
                  <Route path="ingredients/:slug" element={<Shop key="ingredient" preset="ingredient" />} />
                  <Route path="blog" element={<BlogList />} />
                  <Route path="blog/:slug" element={<BlogPostPage />} />
                  <Route path="wishlist" element={<WishlistPage />} />
                  <Route path="contact-us" element={<ContactPage />} />
                  <Route path="distributor" element={<DistributorPage />} />
                  <Route path="made-safe" element={<PolicyPage slug="made-safe" />} />
                  {/* One dynamic route serves every product, including ones created later in the admin. */}
                  <Route path="products/:slug" element={<ProductDetail />} />
                  <Route path="cart" element={<Cart />} />
                  <Route path="checkout" element={<Checkout />} />
                  <Route path="order/:number" element={<OrderConfirmation />} />
                  <Route path="find-your-products" element={<FindProducts />} />
                  <Route path="build-your-routine" element={<RoutineBuilder />} />
                  <Route path="login" element={<Login />} />
                  <Route path="register" element={<Register />} />
                  <Route path="pages/:slug" element={<PolicyPage />} />
                  <Route path="account" element={<AccountLayout />}>
                    <Route index element={<OrdersPage />} />
                    <Route path="orders/:number" element={<OrderDetailPage />} />
                    <Route path="addresses" element={<AddressesPage />} />
                    <Route path="reviews" element={<ReviewsPage />} />
                    <Route path="profile" element={<ProfilePage />} />
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
              </WishlistProvider>
            </CartProvider>
          </AuthProvider>
        </StoreProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
