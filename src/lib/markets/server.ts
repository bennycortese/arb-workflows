import { unstable_cache } from 'next/cache';
import { fetchWithRetry } from '../retry';
import {
  downsample, interleave, kalshiDetail, normalizeKalshiSearchEvent, normalizePolymarketEvent, polymarketDetail,
} from './normalize';
import type { MarketEvent, MarketEventDetail, Platform, PricePoint, Range } from './types';

const GAMMA = 'https://gamma-api.polymarket.com';
const POLY_DATA = 'https://data-api.polymarket.com/v2';
const KALSHI = 'https://api.elections.kalshi.com/trade-api/v2';
// The endpoint behind kalshi.com's own search box. It is not in the public docs, but
// the documented /markets endpoint has no text search and ignores `search`.
const KALSHI_SEARCH = 'https://api.elections.kalshi.com/v1/search/series';

const PREVIEW_OUTCOMES = 3;

async function getJson(url: string): Promise<any> {
  // Raw responses run to several MB, so only the small normalised result is cached
  const res = await fetchWithRetry(url, {
    headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(8000),
  }, 2);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Market data request failed (${res.status})`);
  return res.json();
}

function preview(event: MarketEvent | null): MarketEvent | null {
  return event && { ...event, outcomes: event.outcomes.slice(0, PREVIEW_OUTCOMES) };
}
const present = <T,>(v: T | null): v is T => v !== null;
function unique(events: MarketEvent[]): MarketEvent[] {
  return [...new Map(events.map(e => [`${e.platform}:${e.id}`, e])).values()];
}
/** Nothing to watch once the outcome is all but decided */
const undecided = (e: MarketEvent) => e.outcomes.some(o => o.price > 0.02 && o.price < 0.98);

async function polymarketTrending(tag?: string): Promise<MarketEvent[]> {
  const events = await getJson(
    `${GAMMA}/events?active=true&closed=false&order=volume24hr&ascending=false&limit=12${tag ? `&tag_slug=${tag}` : ''}`);
  return (events ?? []).map((e: any) => preview(normalizePolymarketEvent(e))).filter(present).filter(undecided);
}
async function kalshiTrending(category?: string): Promise<MarketEvent[]> {
  const data = await getJson(
    `${KALSHI_SEARCH}?order_by=trending&status=open&page_size=12${category ? `&category=${encodeURIComponent(category)}` : ''}`);
  return (data?.current_page ?? []).map((e: any) => preview(normalizeKalshiSearchEvent(e))).filter(present).filter(undecided);
}

async function settle(jobs: Promise<MarketEvent[]>[]): Promise<MarketEvent[]> {
  const settled = await Promise.allSettled(jobs);
  for (const r of settled) if (r.status === 'rejected') console.error('[markets]', r.reason?.message ?? r.reason);
  return unique(settled.flatMap(r => (r.status === 'fulfilled' ? r.value : []))).sort((a, b) => b.volume24h - a.volume24h);
}

/** Popular open events from both platforms. One platform being down never hides the other. */
export const getTrendingEvents = unstable_cache(async (): Promise<MarketEvent[]> => {
  const [poly, kalshi] = await Promise.all([
    settle([undefined, 'politics', 'economy', 'crypto', 'tech', 'pop-culture', 'world'].map(polymarketTrending)),
    settle([undefined, 'Politics', 'Elections', 'Economics', 'Crypto', 'Science and Technology', 'Entertainment'].map(kalshiTrending)),
  ]);
  const events = interleave(poly, kalshi);
  // Throwing keeps the last good list instead of caching an empty one
  if (events.length === 0) throw new Error('No market data available');
  return events;
}, ['trending-events-v1'], { revalidate: 120 });

export const searchEvents = unstable_cache(async (q: string): Promise<MarketEvent[]> => {
  const query = encodeURIComponent(q);
  const [poly, kalshi] = await Promise.all([
    settle([getJson(`${GAMMA}/public-search?q=${query}&limit_per_type=12&events_status=active`)
      .then(d => (d?.events ?? []).map((e: any) => preview(normalizePolymarketEvent(e))).filter(present))]),
    settle([getJson(`${KALSHI_SEARCH}?query=${query}&page_size=12`)
      .then(d => (d?.current_page ?? []).map((e: any) => preview(normalizeKalshiSearchEvent(e))).filter(present))]),
  ]);
  return interleave(poly, kalshi);
}, ['search-events-v1'], { revalidate: 60 });

const POLY_ID = /^[a-z0-9][a-z0-9-]{1,200}$/;
const KALSHI_ID = /^[A-Z0-9][A-Z0-9.\-]{1,80}$/;

export const getEvent = unstable_cache(async (platform: Platform, rawId: string): Promise<MarketEventDetail | null> => {
  if (platform === 'polymarket') {
    const slug = rawId.toLowerCase();
    if (!POLY_ID.test(slug)) return null;
    return polymarketDetail((await getJson(`${GAMMA}/events?slug=${slug}&limit=1`))?.[0]);
  }
  const ticker = rawId.toUpperCase();
  if (!KALSHI_ID.test(ticker)) return null;
  return kalshiDetail((await getJson(`${KALSHI}/events/${ticker}?with_nested_markets=true`))?.event);
}, ['event-v1'], { revalidate: 60 });

export type HistoryQuery =
  | { platform: 'polymarket'; tokenId: string }
  | { platform: 'kalshi'; seriesTicker: string; ticker: string };

const POLY_INTERVAL: Record<Range, string> = {
  '1D': '1d&bucket_seconds=600', '1W': '1w&bucket_seconds=3600', '1M': '1m&bucket_seconds=10800', ALL: 'max',
};
const KALSHI_WINDOW: Record<Range, { days: number; period: 1 | 60 | 1440 }> = {
  '1D': { days: 1, period: 1 }, '1W': { days: 7, period: 60 }, '1M': { days: 30, period: 60 }, ALL: { days: 730, period: 1440 },
};

export const getPriceHistory = unstable_cache(async (query: HistoryQuery, range: Range): Promise<PricePoint[]> => {
  if (query.platform === 'polymarket') {
    if (!/^\d{10,90}$/.test(query.tokenId)) return [];
    const data = await getJson(`${POLY_DATA}/prices-history?token_id=${query.tokenId}&interval=${POLY_INTERVAL[range]}`);
    return downsample((data?.data ?? []).map((d: any) => ({ t: d.timestamp, p: Number(d.price) }))
      .filter((d: PricePoint) => Number.isFinite(d.p)));
  }
  if (!KALSHI_ID.test(query.seriesTicker) || !KALSHI_ID.test(query.ticker)) return [];
  const { days, period } = KALSHI_WINDOW[range];
  const end = Math.floor(Date.now() / 1000);
  const data = await getJson(
    `${KALSHI}/series/${query.seriesTicker}/markets/${query.ticker}/candlesticks?start_ts=${end - days * 86400}&end_ts=${end}&period_interval=${period}`);
  return downsample((data?.candlesticks ?? [])
    .map((c: any) => ({ t: c.end_period_ts, p: Number.parseFloat(c.yes_bid?.close_dollars ?? c.price?.close_dollars) }))
    .filter((d: PricePoint) => Number.isFinite(d.p)));
}, ['history-v1'], { revalidate: 120 });

export interface Quote { title: string; price: number; outcomeLabel: string; outcomes: string[]; closed: boolean }

/** Current price of the exact market a workflow node watches */
export const getQuote = unstable_cache(async (platform: Platform, id: string, outcomeIndex: number): Promise<Quote | null> => {
  if (platform === 'kalshi') {
    if (!KALSHI_ID.test(id.toUpperCase())) return null;
    const m = (await getJson(`${KALSHI}/markets/${id.toUpperCase()}`))?.market;
    const price = Number.parseFloat(m?.yes_bid_dollars ?? m?.last_price_dollars);
    if (!m || !Number.isFinite(price)) return null;
    const closed = !['active', 'open', 'initialized'].includes(String(m.status));
    return { title: m.title ?? id, price, outcomeLabel: m.yes_sub_title || 'Yes', outcomes: ['Yes', 'No'], closed };
  }
  if (!POLY_ID.test(id)) return null;
  const m = (await getJson(`${GAMMA}/markets?slug=${id}&limit=1`))?.[0]
    ?? (await getJson(`${GAMMA}/markets?slug=${id}&limit=1&closed=true`))?.[0];
  if (!m) return null;
  const outcomes: string[] = JSON.parse(m.outcomes ?? '[]');
  const price = Number.parseFloat(String(JSON.parse(m.outcomePrices ?? '[]')[outcomeIndex]));
  if (!Number.isFinite(price)) return null;
  return { title: m.question ?? id, price, outcomeLabel: outcomes[outcomeIndex] ?? 'Yes', outcomes, closed: m.closed === true };
}, ['quote-v1'], { revalidate: 30 });
