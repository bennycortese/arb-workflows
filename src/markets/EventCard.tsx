import Link from 'next/link';
import { formatChance, formatVolume, marketPath, type MarketEvent } from '../lib/markets/types';
import { Change, PlatformTag } from './PlatformTag';
import { Thumb } from './Thumb';

export function EventCard({ event }: { event: MarketEvent }) {
  const single = event.outcomes.length === 1;
  const lead = event.outcomes[0];
  const more = event.outcomeCount - event.outcomes.length;
  return (
    <Link
      href={marketPath(event)}
      prefetch={false}
      className="group flex h-full flex-col rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 transition-colors hover:border-white/[0.18] hover:bg-white/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
    >
      <div className="flex items-start gap-3">
        <Thumb src={event.image} title={event.title} />
        <h3 className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-5 text-white">{event.title}</h3>
        {single && (
          <div className="text-right">
            <div className="text-xl font-bold leading-6 tabular-nums text-white">{formatChance(lead.price)}</div>
            <Change value={lead.change24h} className="text-[11px]" />
          </div>
        )}
      </div>

      {single ? (
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.07]" aria-hidden="true">
          <div className="h-full rounded-full bg-cyan-400" style={{ width: `${lead.price * 100}%` }} />
        </div>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {event.outcomes.map(outcome => (
            <li key={outcome.key} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-md bg-white/[0.03] px-2.5 py-1.5 text-xs">
              <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-cyan-400/[0.12]" style={{ width: `${outcome.price * 100}%` }} />
              <span className="relative truncate text-white/80">{outcome.label}</span>
              <span className="relative flex flex-shrink-0 items-center gap-2 font-semibold tabular-nums text-white">
                <Change value={outcome.change24h} className="text-[10px] font-normal" />
                {formatChance(outcome.price)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto flex items-center gap-2 pt-4 text-[11px] text-white/55">
        <PlatformTag platform={event.platform} />
        <span className="truncate tabular-nums">{formatVolume(event)}{more > 0 ? `, ${more} more` : ''}</span>
        <span className="ml-auto flex-shrink-0 font-semibold text-cyan-400 group-hover:text-cyan-300">Set alert</span>
      </div>
    </Link>
  );
}
