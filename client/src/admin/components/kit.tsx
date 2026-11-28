import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../api';
import { useToast } from '../../context/ToastContext';
import { Button, Skeleton, Spinner } from '../../components/ui';
import { Icon } from '../../components/ui/Icon';
import { cx } from '../../lib/format';

export function PageHeader({ title, crumbs = [], actions, subtitle }: { title: string; crumbs?: { label: string; to?: string }[]; actions?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <nav aria-label="Breadcrumb" className="mb-1 text-[12px] text-mist">
          <ol className="flex flex-wrap items-center gap-1">
            <li><Link to="/admin" className="hover:text-forest">Admin</Link></li>
            {crumbs.map((c) => <li key={c.label} className="flex items-center gap-1"><span aria-hidden>/</span>{c.to ? <Link to={c.to} className="hover:text-forest">{c.label}</Link> : <span>{c.label}</span>}</li>)}
          </ol>
        </nav>
        <h1 className="truncate font-serif text-[28px] text-forest">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-mist">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export const Card = ({ children, className, title, actions }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode }) => (
  <section className={cx('rounded-2xl border border-line bg-white p-5', className)}>
    {(title || actions) && <div className="mb-4 flex items-center justify-between gap-3">{title && <h2 className="text-[15px] font-semibold text-forest">{title}</h2>}{actions}</div>}
    {children}
  </section>
);

export function StatCard({ label, value, hint, tone = 'neutral', to, icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'neutral' | 'warn' | 'danger' | 'good'; to?: string; icon?: string }) {
  const toneCls = { neutral: 'text-forest', warn: 'text-[#9A6A12]', danger: 'text-[#9B2C2C]', good: 'text-[#2E6B3A]' }[tone];
  const body = (
    <div className="h-full rounded-2xl border border-line bg-white p-5 transition hover:border-forest/30">
      <div className="flex items-center justify-between"><p className="text-[13px] font-medium text-mist">{label}</p>{icon && <Icon name={icon} className="h-4 w-4 text-mist" />}</div>
      <p className={cx('mt-2 text-[26px] font-semibold tabular-nums', toneCls)}>{value}</p>
      {hint && <p className="mt-1 text-xs text-mist">{hint}</p>}
    </div>
  );
  return to ? <Link to={to} className="block">{body}</Link> : body;
}

export function SearchInput({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  useEffect(() => { const t = setTimeout(() => { if (v !== value) onChange(v); }, 300); return () => clearTimeout(t); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative w-full sm:w-72">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" />
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-3 text-sm focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/10" />
    </div>
  );
}

export function FilterSelect({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 pr-8 text-sm text-forest focus:border-forest focus:outline-none">
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Table({ head, children, loading, empty, colSpan }: { head: ReactNode; children: ReactNode; loading?: boolean; empty?: ReactNode; colSpan: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line bg-ivory/60 text-[12px] uppercase tracking-wide text-mist">{head}</thead>
          <tbody className="divide-y divide-line">
            {loading ? Array.from({ length: 5 }, (_, i) => <tr key={i}><td colSpan={colSpan} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>)
              : empty ? <tr><td colSpan={colSpan} className="px-4 py-12 text-center text-mist">{empty}</td></tr> : children}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export const Th = ({ children, className }: { children?: ReactNode; className?: string }) => <th scope="col" className={cx('px-4 py-3 font-semibold', className)}>{children}</th>;
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cx('px-4 py-3 align-middle', className)}>{children}</td>;

/** Image upload via the server's storage service, with ordering and alt text. */
export function ImageListEditor({ images, onChange, max = 12 }: { images: { url: string; alt: string }[]; onChange: (v: { url: string; alt: string }[]) => void; max?: number }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const next = [...images];
    for (const f of Array.from(files).slice(0, max - images.length)) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast(`${f.name}: use JPEG, PNG or WebP`, 'error'); continue; }
      if (f.size > 5 * 1024 * 1024) { toast(`${f.name} is larger than 5 MB`, 'error'); continue; }
      try { const r = await adminApi.upload(f); next.push({ url: r.url, alt: '' }); } catch (e) { toast((e as Error).message, 'error'); }
    }
    onChange(next);
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  const move = (i: number, d: number) => { const n = [...images]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
  return (
    <div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((im, i) => (
          <li key={im.url + i} className="rounded-xl border border-line p-2">
            <div className="relative"><img src={im.url} alt="" className="aspect-square w-full rounded-lg bg-ivory-deep object-cover" />{i === 0 && <span className="absolute left-2 top-2 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold uppercase text-ivory">Main</span>}</div>
            <input value={im.alt} onChange={(e) => onChange(images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} placeholder="Alt text (describe the image)" aria-label={`Alt text for image ${i + 1}`} className="mt-2 h-9 w-full rounded-lg border border-line px-2 text-xs focus:border-forest focus:outline-none" />
            <div className="mt-2 flex justify-between">
              <div className="flex gap-1">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory disabled:opacity-30" aria-label="Move earlier"><Icon name="chevron-left" className="h-4 w-4" /></button>
                <button type="button" disabled={i === images.length - 1} onClick={() => move(i, 1)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-ivory disabled:opacity-30" aria-label="Move later"><Icon name="chevron-right" className="h-4 w-4" /></button>
              </div>
              <button type="button" onClick={() => onChange(images.filter((_, j) => j !== i))} className="grid h-8 w-8 place-items-center rounded-lg text-[#9B2C2C] hover:bg-[#F6DEDE]" aria-label="Remove image"><Icon name="trash" className="h-4 w-4" /></button>
            </div>
          </li>
        ))}
        {images.length < max && (
          <li>
            <button type="button" onClick={() => input.current?.click()} disabled={busy} className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-mist hover:border-forest hover:text-forest">
              {busy ? <Spinner /> : <Icon name="upload" />}{busy ? 'Uploading…' : 'Upload images'}<span className="text-[11px]">JPEG, PNG, WebP · max 5 MB</span>
            </button>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
          </li>
        )}
      </ul>
    </div>
  );
}

export function SingleImageField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { onChange((await adminApi.upload(f)).url); } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold text-forest">{label}</p>
      <div className="flex items-center gap-3">
        {value ? <img src={value} alt="" className="h-16 w-16 rounded-lg bg-ivory-deep object-cover" /> : <div className="grid h-16 w-16 place-items-center rounded-lg bg-ivory-deep text-mist"><Icon name="upload" className="h-4 w-4" /></div>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" loading={busy} onClick={() => ref.current?.click()}>{value ? 'Replace' : 'Upload'}</Button>
          {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>Remove</Button>}
        </div>
        <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>
    </div>
  );
}

/** UTC timestamp → value for <input type="datetime-local"> (local time). */
export const toInputDate = (v: string | null | undefined) => {
  if (!v) return '';
  const d = new Date(v);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
/** datetime-local value (local time) → ISO UTC string for the API. */
export const fromInputDate = (v: string) => (v ? new Date(v).toISOString() : null);
export const rupees = (paise: number | null | undefined) => (paise == null ? '' : String(paise / 100));
