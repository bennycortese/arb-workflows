import type { Platform } from '../lib/markets/types';

export function PlatformTag({ platform }: { platform: Platform }) {
  return (
    <span className={`${platform === 'kalshi' ? 'badge-kalshi' : 'badge-polymarket'} rounded px-1.5 py-0.5 text-[10px] font-semibold`}>
      {platform === 'kalshi' ? 'Kalshi' : 'Polymarket'}
    </span>
  );
}

export function Change({ value, className = '' }: { value: number | null; className?: string }) {
  const cents = value === null ? 0 : Math.round(value * 100);
  if (cents === 0) return null;
  const up = cents > 0;
  return (
    <span className={`tabular-nums ${up ? 'text-emerald-400' : 'text-red-400'} ${className}`}>
      <span aria-hidden="true">{up ? '▲' : '▼'}</span>
      <span className="sr-only">{up ? 'up' : 'down'}</span> {Math.abs(cents)}¢
    </span>
  );
}
