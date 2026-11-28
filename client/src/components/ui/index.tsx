import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { cx, money } from '../../lib/format';

// ---------- Button ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger' | 'link';
const btnBase = 'inline-flex items-center justify-center gap-2 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40 focus-visible:ring-offset-2 focus-visible:ring-offset-ivory disabled:cursor-not-allowed disabled:opacity-50';
const btnVariants: Record<Variant, string> = {
  primary: 'bg-forest text-ivory hover:bg-forest-soft',
  secondary: 'border border-forest/25 bg-transparent text-forest hover:border-forest hover:bg-forest/5',
  ghost: 'text-forest hover:bg-forest/5',
  accent: 'bg-clay text-white hover:bg-clay-dark',
  danger: 'bg-[#9B2C2C] text-white hover:bg-[#7f2424]',
  link: 'text-forest underline underline-offset-4 hover:text-moss',
};
const btnSizes = { sm: 'h-9 rounded-full px-4 text-[13px]', md: 'h-11 rounded-full px-6 text-sm', lg: 'h-12 rounded-full px-8 text-[15px]' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: keyof typeof btnSizes; loading?: boolean; block?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ variant = 'primary', size = 'md', loading, block, className, children, disabled, ...rest }, ref) => (
  <button ref={ref} className={cx(btnBase, btnVariants[variant], variant !== 'link' && btnSizes[size], block && 'w-full', className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
    {loading && <Spinner className="h-4 w-4" />}
    {children}
  </button>
));

export function ButtonLink({ to, variant = 'primary', size = 'md', className, children }: { to: string; variant?: Variant; size?: keyof typeof btnSizes; className?: string; children: ReactNode }) {
  const cls = cx(btnBase, btnVariants[variant], variant !== 'link' && btnSizes[size], className);
  return /^https?:/.test(to) ? <a href={to} className={cls} rel="noopener noreferrer">{children}</a> : <Link to={to} className={cls}>{children}</Link>;
}

export const Spinner = ({ className = 'h-5 w-5' }: { className?: string }) => (
  <svg className={cx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
);

// ---------- Form fields ----------
const control = 'w-full rounded-xl border border-line bg-white/70 px-4 text-[15px] text-charcoal placeholder:text-mist/60 transition focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15 disabled:bg-ivory-deep';

interface FieldWrap { label?: ReactNode; error?: string; hint?: ReactNode; className?: string; optional?: boolean }
function Wrap({ id, label, error, hint, className, optional, children }: FieldWrap & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-forest">{label}{optional && <span className="ml-1 font-normal text-mist">(optional)</span>}</label>}
      {children}
      {error ? <p id={`${id}-err`} className="mt-1.5 text-[13px] text-[#9B2C2C]" role="alert">{error}</p> : hint ? <p className="mt-1.5 text-[13px] text-mist">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldWrap>(({ label, error, hint, className, optional, id, ...rest }, ref) => {
  const auto = useId();
  const fid = id || auto;
  return (
    <Wrap id={fid} label={label} error={error} hint={hint} className={className} optional={optional}>
      <input ref={ref} id={fid} className={cx(control, 'h-11', error && 'border-[#9B2C2C]')} aria-invalid={!!error || undefined} aria-describedby={error ? `${fid}-err` : undefined} {...rest} />
    </Wrap>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FieldWrap>(({ label, error, hint, className, optional, id, ...rest }, ref) => {
  const auto = useId();
  const fid = id || auto;
  return (
    <Wrap id={fid} label={label} error={error} hint={hint} className={className} optional={optional}>
      <textarea ref={ref} id={fid} className={cx(control, 'min-h-[96px] py-3', error && 'border-[#9B2C2C]')} aria-invalid={!!error || undefined} {...rest} />
    </Wrap>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldWrap>(({ label, error, hint, className, optional, id, children, ...rest }, ref) => {
  const auto = useId();
  const fid = id || auto;
  return (
    <Wrap id={fid} label={label} error={error} hint={hint} className={className} optional={optional}>
      <div className="relative">
        <select ref={ref} id={fid} className={cx(control, 'h-11 appearance-none pr-10', error && 'border-[#9B2C2C]')} aria-invalid={!!error || undefined} {...rest}>{children}</select>
        <Icon name="chevron-down" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" />
      </div>
    </Wrap>
  );
});

export function Checkbox({ label, checked, onChange, description, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex cursor-pointer items-start gap-3 text-sm', disabled && 'cursor-not-allowed opacity-60')}>
      <input id={id} type="checkbox" className="mt-0.5 h-[18px] w-[18px] shrink-0 rounded border-line accent-forest" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="text-charcoal">{label}</span>{description && <span className="block text-[13px] text-mist">{description}</span>}</span>
    </label>
  );
}

// ---------- Display ----------
const badgeTones = {
  neutral: 'bg-ivory-deep text-forest', sage: 'bg-sage-soft text-forest', clay: 'bg-clay-soft text-clay-dark', forest: 'bg-forest text-ivory',
  warn: 'bg-[#FBEFD5] text-[#7A5410]', danger: 'bg-[#F6DEDE] text-[#8A2626]', success: 'bg-[#DDEEDC] text-[#24522E]', info: 'bg-[#E1EAF2] text-[#24435E]',
};
export type BadgeTone = keyof typeof badgeTones;
export const Badge = ({ tone = 'neutral', children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) => (
  <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide', badgeTones[tone], className)}>{children}</span>
);

export function Price({ price, compareAt, from, className, size = 'md', showPercent = true }: { price: number; compareAt?: number | null; from?: boolean; className?: string; size?: 'sm' | 'md' | 'lg'; showPercent?: boolean }) {
  const s = { sm: 'text-sm', md: 'text-[15px]', lg: 'text-2xl' }[size];
  return (
    <span className={cx('inline-flex flex-wrap items-baseline gap-x-2', className)}>
      <span className={cx('font-semibold text-forest', s)}>{from && <span className="mr-1 text-[0.8em] font-medium text-mist">From</span>}{money(price)}</span>
      {compareAt != null && compareAt > price && (
        <>
          <span className={cx('text-mist line-through', size === 'lg' ? 'text-base' : 'text-[13px]')}><span className="sr-only">Regular price </span>{money(compareAt)}</span>
          {showPercent && <span className={cx('font-semibold text-clay', size === 'lg' ? 'text-sm' : 'text-[12px]')}>{Math.round(((compareAt - price) / compareAt) * 100)}% off</span>}
        </>
      )}
    </span>
  );
}

export function Stars({ value, count, size = 'h-4 w-4', showCount = true }: { value: number | null; count?: number; size?: string; showCount?: boolean }) {
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`Rated ${value.toFixed(1)} out of 5${count != null ? ` from ${count} reviews` : ''}`}>
      <span className="flex text-clay">{[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" className={cx(size, i > Math.round(value) && 'opacity-25')} />)}</span>
      {showCount && count != null && <span className="text-[13px] text-mist">({count})</span>}
    </span>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cx('relative overflow-hidden rounded-lg bg-ivory-deep', className)} aria-hidden>
    <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/50 to-transparent" />
  </div>
);

export function EmptyState({ icon = 'leaf', title, body, action }: { icon?: string; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-sage-wash text-moss"><Icon name={icon} /></span>
      <h3 className="font-serif text-xl text-forest">{title}</h3>
      {body && <p className="mt-2 max-w-md text-sm text-mist">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error | null; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-2xl bg-clay-soft/50 px-6 py-12 text-center" role="alert">
      <Icon name="alert" className="mb-3 h-6 w-6 text-clay-dark" />
      <p className="font-semibold text-clay-dark">We couldn’t load this right now.</p>
      <p className="mt-1 text-sm text-mist">{error?.message}</p>
      {onRetry && <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}><Icon name="refresh" className="h-4 w-4" />Try again</Button>}
    </div>
  );
}

export function QuantityStepper({ value, onChange, max = 10, min = 1, label = 'Quantity', size = 'md' }: { value: number; onChange: (n: number) => void; max?: number; min?: number; label?: string; size?: 'sm' | 'md' }) {
  const h = size === 'sm' ? 'h-9' : 'h-11';
  return (
    <div className={cx('inline-flex items-center rounded-full border border-line bg-white/60', h)} role="group" aria-label={label}>
      <button type="button" className={cx('grid place-items-center text-forest disabled:opacity-30', size === 'sm' ? 'w-8' : 'w-10')} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Decrease quantity"><Icon name="minus" className="h-4 w-4" /></button>
      <span className="w-7 text-center text-sm font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={cx('grid place-items-center text-forest disabled:opacity-30', size === 'sm' ? 'w-8' : 'w-10')} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Increase quantity"><Icon name="plus" className="h-4 w-4" /></button>
    </div>
  );
}

export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav className="flex items-center justify-center gap-1" aria-label="Pagination">
      <button className="grid h-9 w-9 place-items-center rounded-full text-forest hover:bg-forest/5 disabled:opacity-30" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><Icon name="chevron-left" className="h-4 w-4" /></button>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-mist">…</span>}
          <button className={cx('h-9 min-w-9 rounded-full px-3 text-sm font-semibold', n === page ? 'bg-forest text-ivory' : 'text-forest hover:bg-forest/5')} aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)}>{n}</button>
        </span>
      ))}
      <button className="grid h-9 w-9 place-items-center rounded-full text-forest hover:bg-forest/5 disabled:opacity-30" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><Icon name="chevron-right" className="h-4 w-4" /></button>
    </nav>
  );
}

// ---------- Overlays ----------
function useOverlay(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.querySelector<HTMLElement>('[data-autofocus],button,a[href],input')?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  return ref;
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' }) {
  const ref = useOverlay(open, onClose);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-3xl' }[size];
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="absolute inset-0 animate-fade-in bg-forest-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={ref} className={cx('relative max-h-[92vh] w-full animate-rise overflow-auto rounded-t-3xl bg-ivory-card shadow-soft sm:rounded-3xl', w)}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-ivory-card px-6 py-4">
          <h2 className="font-serif text-xl text-forest">{title}</h2>
          <button onClick={onClose} className="-mr-2 grid h-9 w-9 place-items-center rounded-full hover:bg-forest/5" aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, children, footer, side = 'right' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; side?: 'left' | 'right' }) {
  const ref = useOverlay(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="absolute inset-0 animate-fade-in bg-forest-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={ref} className={cx('absolute top-0 flex h-full w-full max-w-[420px] flex-col bg-ivory-card shadow-soft', side === 'right' ? 'right-0 animate-slide-in' : 'left-0 animate-fade-in')}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-serif text-xl text-forest">{title}</h2>
          <button onClick={onClose} className="-mr-2 grid h-9 w-9 place-items-center rounded-full hover:bg-forest/5" aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-line p-5">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, body, confirmLabel = 'Confirm', tone = 'primary', loading, onConfirm, onClose, children }: { open: boolean; title: string; body?: ReactNode; confirmLabel?: string; tone?: 'primary' | 'danger'; loading?: boolean; onConfirm: () => void; onClose: () => void; children?: ReactNode }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={tone} loading={loading} onClick={onConfirm} data-autofocus>{confirmLabel}</Button></>}>
      {body && <div className="text-sm text-mist">{body}</div>}
      {children}
    </Modal>
  );
}

export const Container = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx('mx-auto w-full max-w-site px-4 sm:px-6 lg:px-10', className)}>{children}</div>
);

export const Eyebrow = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cx('mb-3 text-[11px] font-bold uppercase tracking-[0.2em] text-moss', className)}>{children}</p>
);
