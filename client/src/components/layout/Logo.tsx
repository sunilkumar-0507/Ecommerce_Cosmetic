import { Link } from 'react-router-dom';
import { cx } from '../../lib/format';
import { useStore } from '../../context/StoreContext';

/** Original round monogram: a droplet-leaf inside a solid disc. */
export function LogoMark({ className = 'h-11 w-11', tone = 'dark' }: { className?: string; tone?: 'dark' | 'light' }) {
  const bg = tone === 'dark' ? '#111' : '#fff';
  const fg = tone === 'dark' ? '#fff' : '#111';
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <circle cx="24" cy="24" r="24" fill={bg} />
      <path d="M24 9.5c6.3 5.6 9.2 11.3 9.2 16.1a9.2 9.2 0 0 1-18.4 0c0-4.8 2.9-10.5 9.2-16.1Z" fill="none" stroke={fg} strokeWidth="2" />
      <path d="M24 19v17.5M24 26.5l3.8-3.4M24 31l-3.8-3.4" stroke={fg} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ to = '/', className, tone = 'forest', suffix, compact }: { to?: string; className?: string; tone?: 'forest' | 'ivory'; suffix?: string; compact?: boolean }) {
  const { store } = useStore();
  const name = store?.settings.store.name || 'Qirevane';
  const tagline = store?.settings.store.tagline || '';
  const light = tone === 'ivory';
  return (
    <Link to={to} className={cx('inline-flex items-center gap-2.5', light ? 'text-white' : 'text-forest', className)} aria-label={`${name} home`}>
      <LogoMark className={compact ? 'h-9 w-9' : 'h-11 w-11 sm:h-12 sm:w-12'} tone={light ? 'light' : 'dark'} />
      <span className="flex flex-col leading-none">
        <span className={cx('font-medium uppercase tracking-[0.18em]', compact ? 'text-lg' : 'text-[22px] sm:text-[26px]')}>{name}<sup className="ml-0.5 text-[9px] tracking-normal">TM</sup></span>
        {!compact && tagline && <span className={cx('mt-1 text-[10px] font-semibold tracking-wide sm:text-[11px]', light ? 'text-white/70' : 'text-forest/80')}>{tagline}</span>}
      </span>
      {suffix && <span className="ml-1 rounded-full bg-pink px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">{suffix}</span>}
    </Link>
  );
}
