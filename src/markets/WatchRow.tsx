'use client';

import type { WorkflowNode } from '../atoms';
import { formatCents } from '../lib/markets/types';
import { nodeQuoteItem, quoteKey, type Quote } from '../lib/markets/useQuotes';

/** How close a watched market is to its target */
export function WatchRow({ node, quotes }: { node: WorkflowNode; quotes: Record<string, Quote> }) {
  const item = nodeQuoteItem(node);
  if (!item) return <p className="text-xs text-amber-300/90">Choose a market to finish this alert</p>;

  const quote = quotes[quoteKey(item)];
  const { priceThreshold, direction } = node.config as { priceThreshold: string; direction: string };
  const target = Number.parseFloat(priceThreshold);
  const reached = quote && (direction === 'any' || (direction === 'above' ? quote.price >= target : quote.price <= target));
  const away = quote ? Math.abs(quote.price - target) : 0;
  const status = !quote ? 'Loading price…'
    : quote.closed ? 'Market has ended'
    : direction === 'any' ? 'Any price'
    : reached ? 'At your price' : `${formatCents(away)} away`;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-xs text-white/75" title={quote?.title ?? item.id}>{quote?.title ?? item.id}</span>
        <span className="flex-shrink-0 text-sm font-bold tabular-nums text-white">{quote ? formatCents(quote.price) : '–'}</span>
      </div>
      {direction !== 'any' && (
        <div className="relative mt-1.5 h-1.5 rounded-full bg-white/[0.08]" aria-hidden="true">
          {quote && <div className="h-full rounded-full bg-cyan-400" style={{ width: `${quote.price * 100}%` }} />}
          {Number.isFinite(target) && <span className="absolute -top-[3px] h-3 w-0.5 rounded bg-amber-400" style={{ left: `${target * 100}%` }} />}
        </div>
      )}
      <div className="mt-1.5 flex justify-between gap-3 text-[11px] tabular-nums text-white/55">
        <span className="truncate">{quote && quote.outcomeLabel !== 'Yes' ? quote.outcomeLabel : item.platform === 'kalshi' ? 'Kalshi' : 'Polymarket'}</span>
        <span className={reached && !quote?.closed ? 'text-emerald-400' : ''}>
          {status}{direction !== 'any' && Number.isFinite(target) ? `, target ${formatCents(target)}` : ''}
        </span>
      </div>
    </div>
  );
}
