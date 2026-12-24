'use client';

import { useMemo } from 'react';
import { formatCents } from '../lib/markets/types';
import { quoteKey, useQuotes, type Quote, type QuoteItem } from '../lib/markets/useQuotes';

export function useQuote(item: QuoteItem | null): Quote | undefined {
  const key = item ? quoteKey(item) : '';
  const items = useMemo(() => (item ? [item] : []), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useQuotes(items)[key];
}

/** The chosen market in a builder node: its real title and price instead of a raw ID */
export function SelectedMarket({ id, quote, onClear }: { id: string; quote: Quote | undefined; onClear: () => void }) {
  return (
    <div className="mt-2 flex items-start gap-2 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-xs font-medium leading-5 text-white" title={id}>{quote?.title ?? id}</p>
        {quote && (
          <p className="mt-0.5 text-[11px] tabular-nums text-white/60">
            {quote.closed ? 'This market has ended' : `${quote.outcomeLabel} is ${formatCents(quote.price)} now`}
          </p>
        )}
      </div>
      <button type="button" aria-label="Choose a different market" onClick={onClear}
        onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}
        className="nodrag nopan -mr-1 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded text-white/50 hover:bg-white/[0.08] hover:text-white">
        ×
      </button>
    </div>
  );
}
