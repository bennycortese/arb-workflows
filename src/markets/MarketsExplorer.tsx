'use client';

import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, type MarketEvent, type Platform } from '../lib/markets/types';
import { EventCard } from './EventCard';

const PLATFORMS: { value: Platform | 'all'; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'kalshi', label: 'Kalshi' }, { value: 'polymarket', label: 'Polymarket' },
];
const SORTS = { trending: 'Trending', movers: 'Biggest movers', ending: 'Ending soon' } as const;
type Sort = keyof typeof SORTS;

const biggestMove = (e: MarketEvent) => Math.max(0, ...e.outcomes.map(o => Math.abs(o.change24h ?? 0)));

function sortEvents(events: MarketEvent[], sort: Sort): MarketEvent[] {
  if (sort === 'movers') return [...events].sort((a, b) => biggestMove(b) - biggestMove(a));
  if (sort === 'ending') {
    const now = Date.now();
    return events
      .filter(e => e.endDate && Date.parse(e.endDate) > now)
      .sort((a, b) => Date.parse(a.endDate!) - Date.parse(b.endDate!));
  }
  return events;
}

export function MarketsExplorer({ events }: { events: MarketEvent[] }) {
  const [category, setCategory] = useState<string>('Trending');
  const [platform, setPlatform] = useState<Platform | 'all'>('all');
  const [sort, setSort] = useState<Sort>('trending');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MarketEvent[] | null>(null);
  const [error, setError] = useState('');

  const q = query.trim();
  const searching = q.length >= 2;

  useEffect(() => {
    setError('');
    setResults(null);
    if (!searching) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/markets/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setResults(data.events);
      } catch (e) {
        if (controller.signal.aborted) return;
        setError(e instanceof Error && e.message ? e.message : 'Search is unavailable right now');
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [q, searching]);

  const shown = useMemo(() => {
    const base = searching ? results ?? [] : events.filter(e => category === 'Trending' || e.category === category);
    return sortEvents(base.filter(e => platform === 'all' || e.platform === platform), sort);
  }, [searching, results, events, category, platform, sort]);

  const pending = searching && results === null && !error;

  return (
    <div>
      <div className="relative">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" className="absolute left-4 top-1/2 -translate-y-1/2 text-white/50">
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" /><path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          type="text" role="searchbox" aria-label="Search Kalshi and Polymarket markets" value={query}
          onChange={e => setQuery(e.target.value)} placeholder="Search markets or paste a Kalshi or Polymarket link"
          className="!h-12 !rounded-xl !pl-11 !text-base"
        />
      </div>

      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Category">
          {['Trending', ...CATEGORIES].map(name => (
            <button key={name} type="button" aria-pressed={!searching && category === name}
              onClick={() => { setCategory(name); setQuery(''); }}
              className={`flex-shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${!searching && category === name ? 'bg-white text-black' : 'text-white/65 hover:bg-white/[0.07] hover:text-white'}`}>
              {name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex rounded-lg border border-white/[0.08] p-0.5" role="group" aria-label="Platform">
            {PLATFORMS.map(p => (
              <button key={p.value} type="button" aria-pressed={platform === p.value} onClick={() => setPlatform(p.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${platform === p.value ? 'bg-white/[0.12] text-white' : 'text-white/60 hover:text-white'}`}>
                {p.label}
              </button>
            ))}
          </div>
          <select aria-label="Sort markets" value={sort} onChange={e => setSort(e.target.value as Sort)} className="!w-auto !py-1.5 !text-xs">
            {Object.entries(SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      <p className="sr-only" role="status">
        {pending ? 'Searching' : `${shown.length} markets`}
      </p>

      {pending ? (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-44 animate-pulse rounded-xl bg-white/[0.04]" />)}
        </div>
      ) : shown.length > 0 ? (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(event => <EventCard key={`${event.platform}:${event.id}`} event={event} />)}
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-white/[0.08] px-6 py-16 text-center">
          <p className="font-semibold text-white">{error || (searching ? `No open markets match “${q}”` : 'No markets here right now')}</p>
          <p className="mt-2 text-sm text-white/60">
            {error ? 'Try again in a moment.' : 'Try fewer words, or switch the category or platform.'}
          </p>
        </div>
      )}
    </div>
  );
}
