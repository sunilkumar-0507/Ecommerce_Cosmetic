import { Link, useLocation, useParams } from 'react-router-dom';
import { cartApi } from '../api/store';
import { useAsync } from '../lib/useAsync';
import { useSeo } from '../lib/seo';
import { useAuth } from '../context/AuthContext';
import { ButtonLink, Container, EmptyState, Skeleton } from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { OrderSummary, OrderTimeline } from './account/OrderParts';

export default function OrderConfirmation() {
  const { number = '' } = useParams();
  const loc = useLocation() as { state?: { token?: string; placed?: boolean } };
  const { user } = useAuth();
  let token = loc.state?.token;
  if (!token) { try { token = sessionStorage.getItem(`qv-order-${number}`) || undefined; } catch { /* ignore */ } }
  const { data: o, loading, error } = useAsync(() => cartApi.order(number, token), [number, token, user?.id]);
  useSeo({ title: `Order ${number} — Qirevane`, noindex: true });

  if (loading) return <Container className="py-14"><Skeleton className="h-96" /></Container>;
  if (error || !o) return <Container className="py-14"><EmptyState icon="search" title="We couldn’t find that order" body="Sign in to the account you used to order, or check the link in your confirmation." action={<ButtonLink to="/login">Sign in</ButtonLink>} /></Container>;

  return (
    <Container className="max-w-3xl py-10 sm:py-14">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-sage-soft text-forest"><Icon name="check" className="h-7 w-7" /></span>
        <h1 className="mt-5 font-serif text-4xl font-light text-forest">{loc.state?.placed ? 'Thank you for your order' : `Order ${o.order_number}`}</h1>
        <p className="mt-2 text-mist">Your order number is <strong className="text-forest">{o.order_number}</strong>. Keep it for reference — we’ll contact you at {o.email} about this order.</p>
        {o.payment_method === 'dev_simulated' && <p className="mx-auto mt-4 max-w-lg rounded-xl bg-[#FBEFD5] px-4 py-2 text-[13px] text-[#7A5410]">This order used <strong>development payment mode</strong>. The payment was simulated — no money was charged.</p>}
        {o.payment_method === 'cod' && <p className="mt-4 text-sm text-mist">Please keep the total ready to pay in cash on delivery.</p>}
      </div>
      <div className="mt-10 space-y-8">
        <OrderTimeline order={o} />
        <OrderSummary order={o} />
      </div>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <ButtonLink to="/shop" variant="secondary">Continue shopping</ButtonLink>
        {user && !user.is_staff ? <ButtonLink to={`/account/orders/${o.order_number}`}>View in your account</ButtonLink> : <Link to="/register" className="self-center text-sm font-semibold text-forest underline">Create an account to track orders</Link>}
      </div>
    </Container>
  );
}
