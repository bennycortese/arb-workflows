'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { formatCents, formatChance, RANGES, type MarketEventDetail, type Outcome, type PricePoint, type Range } from '../lib/markets/types';
import { AlertTicket } from './AlertTicket';
import { clampTarget, defaultTarget } from './alertDraft';
import { Change } from './PlatformTag';
import { PriceChart } from './PriceChart';

const VISIBLE = 8;

function historyUrl(event: MarketEventDetail, outcome: Outcome, range: Range): string | null {
  if (event.platform === 'polymarket') return outcome.tokenId ? `/api/markets/history?token=${outcome.tokenId}&range=${range}` : null;
  if (!event.seriesTicker) return null;
  return `/api/markets/history?series=${encodeURIComponent(event.seriesTicker)}&ticker=${encodeURIComponent(outcome.marketId)}&range=${range}`;
}

export function MarketView({ event, initialHistory }: { event: MarketEventDetail; initialHistory: PricePoint[] }) {
  const router = useRouter();
  const path = usePathname();
  const [selectedKey, setSelectedKey] = useState(event.outcomes[0].key);
  const outcome = event.outcomes.find(o => o.key === selectedKey) ?? event.outcomes[0];
  const [target, setTarget] = useState(() => defaultTarget(event.outcomes[0].price));
  const [range, setRange] = useState<Range>('1W');
  const [points, setPoints] = useState(initialHistory);
  const [loading, setLoading] = useState(false);
  const [scrub, setScrub] = useState<PricePoint | null>(null);
  const [showAll, setShowAll] = useState(false);
  const ticketRef = useRef<HTMLDivElement>(null);
  const firstLoad = useRef(true);
  const onScrub = useCallback((p: PricePoint | null) => setScrub(p), []);

  // Bring back the ticket after a sign-up that left the page
  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem('marketping_alert_draft') ?? 'null');
      if (draft?.draftKey !== path) return;
      sessionStorage.removeItem('marketping_alert_draft');
      if (event.outcomes.some(o => o.key === draft.outcome)) setSelectedKey(draft.outcome);
      setTarget(clampTarget(Number(draft.target) || 50));
    } catch { /* a broken draft is not worth interrupting anyone for */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep prices current while the page is open
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, 60_000);
    return () => clearInterval(timer);
  }, [router]);

  const url = historyUrl(event, outcome, range);
  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      if (initialHistory.length > 0) return;
    }
    if (!url) { setPoints([]); return; }
    const controller = new AbortController();
    setLoading(true);
    fetch(url, { signal: controller.signal })
      .then(r => (r.ok ? r.json() : { points: [] }))
      .then(d => { setPoints(d.points ?? []); setLoading(false); })
      .catch(() => { if (!controller.signal.aborted) { setPoints([]); setLoading(false); } });
    return () => controller.abort();
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  function choose(next: Outcome) {
    setSelectedKey(next.key);
    setTarget(defaultTarget(next.price));
    if (window.matchMedia('(max-width: 1023px)').matches) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      ticketRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    }
  }

  const price = scrub?.p ?? outcome.price;
  const rangeChange = points.length > 1 ? price - points[0].p : null;
  const visible = showAll ? event.outcomes : event.outcomes.slice(0, VISIBLE);

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <p className="truncate text-sm text-white/65">{outcome.label}</p>
        <div className="mt-1 flex items-baseline gap-3">
          <span className="text-4xl font-bold tabular-nums tracking-tight text-white">{formatCents(price)}</span>
          <span className="text-sm">
            <Change value={rangeChange} /> <span className="text-white/50">{range === 'ALL' ? 'all time' : `past ${{ '1D': 'day', '1W': 'week', '1M': 'month' }[range]}`}</span>
          </span>
        </div>

        <div className={`mt-4 transition-opacity ${loading ? 'opacity-40' : ''}`} aria-busy={loading}>
          <PriceChart points={points} range={range} target={target / 100} label={outcome.label} onScrub={onScrub} />
        </div>
        <div className="mt-2 flex gap-1" role="group" aria-label="Chart range">
          {RANGES.map(r => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold ${range === r ? 'bg-cyan-400/15 text-cyan-300' : 'text-white/60 hover:bg-white/[0.06] hover:text-white'}`}>
              {r === 'ALL' ? 'All' : r}
            </button>
          ))}
        </div>

        {event.outcomes.length > 1 && (
          <section className="mt-10">
            <h2 className="text-lg font-bold text-white">All outcomes</h2>
            <ul className="mt-3 divide-y divide-white/[0.06] border-y border-white/[0.06]">
              {visible.map(o => (
                <li key={o.key}>
                  <button type="button" aria-pressed={o.key === outcome.key} onClick={() => choose(o)}
                    className={`flex w-full items-center gap-4 px-3 py-3 text-left transition-colors hover:bg-white/[0.04] ${o.key === outcome.key ? 'bg-cyan-400/[0.07]' : ''}`}>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-white">{o.label}</span>
                    <Change value={o.change24h} className="text-xs" />
                    <span className="w-14 text-right text-base font-bold tabular-nums text-white">{formatChance(o.price)}</span>
                    <span className="w-16 rounded-md border border-white/[0.12] py-1.5 text-center text-xs font-semibold tabular-nums text-cyan-300">{formatCents(o.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {event.outcomes.length > VISIBLE && (
              <button type="button" onClick={() => setShowAll(v => !v)} className="mt-3 text-sm font-medium text-cyan-400 hover:text-cyan-300">
                {showAll ? 'Show fewer' : `Show all ${event.outcomes.length}`}
              </button>
            )}
          </section>
        )}
      </div>

      <div ref={ticketRef} className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-5">
          <AlertTicket platform={event.platform} title={event.title} outcome={outcome} target={target} onTarget={setTarget} draftKey={path} />
        </div>
      </div>
    </div>
  );
}
