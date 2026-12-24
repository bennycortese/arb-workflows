'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Quote } from './server';

export type { Quote };
export interface QuoteItem { platform: 'kalshi' | 'polymarket'; id: string; outcomeIndex: number }

export const quoteKey = (i: QuoteItem) => `${i.platform}:${i.id}:${i.outcomeIndex}`;

/** The market a source node watches, or null when none is chosen yet */
export function nodeQuoteItem(node: { type: string; config: unknown }): QuoteItem | null {
  const config = node.config as { marketTicker?: string; marketSlug?: string; outcomeIndex?: string };
  if (node.type === 'kalshi' && config.marketTicker?.trim()) return { platform: 'kalshi', id: config.marketTicker.trim(), outcomeIndex: 0 };
  if (node.type === 'polymarket' && config.marketSlug?.trim()) {
    return { platform: 'polymarket', id: config.marketSlug.trim(), outcomeIndex: Number.parseInt(config.outcomeIndex ?? '0', 10) || 0 };
  }
  return null;
}

/** Live prices for the given markets, refreshed every minute while the tab is visible */
export function useQuotes(items: QuoteItem[]): Record<string, Quote> {
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const signature = useMemo(() => JSON.stringify([...new Map(items.map(i => [quoteKey(i), i])).values()]), [items]);

  useEffect(() => {
    if (signature === '[]') return;
    let active = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/markets/quotes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: `{"items":${signature}}` })
        .then(r => (r.ok ? r.json() : null))
        .then(d => { if (active && d?.quotes) setQuotes(current => ({ ...current, ...d.quotes })); })
        .catch(() => { /* prices are a bonus here; the alert itself runs on the server */ });
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => { active = false; clearInterval(timer); };
  }, [signature]);

  return quotes;
}
