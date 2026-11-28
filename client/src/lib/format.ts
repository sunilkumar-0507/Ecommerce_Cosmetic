const inr0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Format integer paise as INR (₹1,299 or ₹1,299.50). */
export function money(paise: number | null | undefined): string {
  if (paise == null || Number.isNaN(paise)) return '—';
  return paise % 100 === 0 ? inr0.format(paise / 100) : inr2.format(paise / 100);
}

export function date(value: string | Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const d = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', opts);
}

export const dateTime = (v: string) => date(v, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const titleCase = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export function slugify(input: string): string {
  return input.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 160);
}

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending', confirmed: 'Confirmed', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled',
  paid: 'Paid', failed: 'Failed', void: 'Voided', refund_pending: 'Refund pending', refunded: 'Refunded',
  draft: 'Draft', published: 'Published', archived: 'Archived', approved: 'Approved', rejected: 'Rejected',
};
export const statusLabel = (s: string) => STATUS_LABELS[s] || titleCase(s);
