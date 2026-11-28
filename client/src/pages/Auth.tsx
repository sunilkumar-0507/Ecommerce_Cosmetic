import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../api/client';
import { useSeo } from '../lib/seo';
import { Button, Container, Input } from '../components/ui';
import { LogoMark } from '../components/layout/Logo';

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : null);

function Shell({ title, subtitle, children }: { title: string; subtitle: React.ReactNode; children: React.ReactNode }) {
  return (
    <Container className="flex justify-center py-14 sm:py-20">
      <div className="w-full max-w-md">
        <div className="text-center">
          <span className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-full bg-sage-wash text-forest"><LogoMark /></span>
          <h1 className="font-serif text-4xl font-light text-forest">{title}</h1>
          <p className="mt-2 text-sm text-mist">{subtitle}</p>
        </div>
        <div className="mt-8 rounded-3xl bg-ivory-card p-6 ring-1 ring-line sm:p-8">{children}</div>
      </div>
    </Container>
  );
}

export function Login() {
  const { login, user, ready } = useAuth();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState<{ message?: string; fields?: Record<string, string> }>({});
  const [busy, setBusy] = useState(false);
  useSeo({ title: 'Sign in — Qirevane', noindex: true });
  if (ready && user) return <Navigate to={safeNext(sp.get('next')) || (user.is_staff ? '/admin' : '/account')} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr({});
    try {
      const u = await login(f.email.trim(), f.password);
      nav(safeNext(sp.get('next')) || (u.is_staff ? '/admin' : '/account'), { replace: true });
    } catch (e2) {
      const ae = e2 as ApiError;
      setErr({ message: ae.message, fields: ae.fields });
    } finally { setBusy(false); }
  };

  return (
    <Shell title="Welcome back" subtitle={<>New here? <Link to={`/register${sp.get('next') ? `?next=${encodeURIComponent(sp.get('next')!)}` : ''}`} className="font-semibold text-forest underline">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err.message && !Object.keys(err.fields || {}).length && <p className="rounded-xl bg-clay-soft px-4 py-3 text-sm text-clay-dark" role="alert">{err.message}</p>}
        <Input label="Email" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={err.fields?.email} required />
        <Input label="Password" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} error={err.fields?.password} required />
        <Button type="submit" block size="lg" loading={busy}>Sign in</Button>
      </form>
    </Shell>
  );
}

export function Register() {
  const { register, user, ready } = useAuth();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [f, setF] = useState({ first_name: '', last_name: '', email: '', phone: '', password: '' });
  const [err, setErr] = useState<{ message?: string; fields?: Record<string, string> }>({});
  const [busy, setBusy] = useState(false);
  useSeo({ title: 'Create an account — Qirevane', noindex: true });
  if (ready && user) return <Navigate to={safeNext(sp.get('next')) || '/account'} replace />;

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.first_name.trim()) e.first_name = 'Enter your first name';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Enter a valid email address';
    if (f.phone && !/^(\+91[\s-]?)?[6-9]\d{9}$/.test(f.phone.trim())) e.phone = 'Enter a valid 10-digit Indian mobile number';
    if (f.password.length < 10 || !/[a-zA-Z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'Use at least 10 characters with a letter and a number';
    return e;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = validate();
    if (Object.keys(v).length) { setErr({ fields: v }); return; }
    setBusy(true); setErr({});
    try {
      await register({ ...f, email: f.email.trim(), phone: f.phone.trim() || undefined });
      nav(safeNext(sp.get('next')) || '/account', { replace: true });
    } catch (e2) {
      const ae = e2 as ApiError;
      setErr({ message: ae.message, fields: ae.fields });
    } finally { setBusy(false); }
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <Shell title="Create your account" subtitle={<>Already have one? <Link to="/login" className="font-semibold text-forest underline">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err.message && !Object.keys(err.fields || {}).length && <p className="rounded-xl bg-clay-soft px-4 py-3 text-sm text-clay-dark" role="alert">{err.message}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" autoComplete="given-name" value={f.first_name} onChange={set('first_name')} error={err.fields?.first_name} />
          <Input label="Last name" optional autoComplete="family-name" value={f.last_name} onChange={set('last_name')} />
        </div>
        <Input label="Email" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={err.fields?.email} />
        <Input label="Mobile number" optional type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} error={err.fields?.phone} />
        <Input label="Password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} error={err.fields?.password} hint="At least 10 characters, including a letter and a number." />
        <Button type="submit" block size="lg" loading={busy}>Create account</Button>
        <p className="text-center text-xs text-mist">By creating an account you agree to our <Link to="/pages/terms" className="underline">terms</Link> and <Link to="/pages/privacy" className="underline">privacy policy</Link>.</p>
      </form>
    </Shell>
  );
}
