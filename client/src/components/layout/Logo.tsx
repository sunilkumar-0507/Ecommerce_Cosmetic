import { Link } from 'react-router-dom';
import { cx } from '../../lib/format';

/** Original Qirevane mark: a single droplet-leaf with a central vein, paired with a serif wordmark. */
export function LogoMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M16 3.5c5.6 5 8.2 10.1 8.2 14.4a8.2 8.2 0 0 1-16.4 0c0-4.3 2.6-9.4 8.2-14.4Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M16 12v15.5M16 18.5l3.3-3M16 22.5l-3.3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ to = '/', className, tone = 'forest', suffix }: { to?: string; className?: string; tone?: 'forest' | 'ivory'; suffix?: string }) {
  return (
    <Link to={to} className={cx('inline-flex items-center gap-2', tone === 'ivory' ? 'text-ivory' : 'text-forest', className)} aria-label="Qirevane home">
      <LogoMark />
      <span className="font-serif text-[22px] font-medium leading-none tracking-[0.04em]">Qirevane</span>
      {suffix && <span className="ml-1 rounded-full bg-sage-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-forest">{suffix}</span>}
    </Link>
  );
}
