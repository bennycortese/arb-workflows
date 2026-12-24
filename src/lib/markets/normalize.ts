import type { Category, MarketEvent, MarketEventDetail, Outcome, PricePoint } from './types';

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};
function jsonArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  try { const v = JSON.parse(String(raw ?? '[]')); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
}

// First match wins, so specific topics come before broad ones
const TAGS: [Category, RegExp][] = [
  ['Sports', /^(sports|games|nba|nfl|nhl|mlb|soccer|tennis|esports|cfb|ufc|boxing)$/],
  ['Crypto', /^(crypto|bitcoin|ethereum|solana|crypto-prices)$/],
  ['Economy', /^(economy|fed|fomc|fed-rates|finance|business|inflation|macro-indicators|stocks|commodities)$/],
  ['Politics', /^(politics|elections|trump|congress|us-presidential-election)$/],
  ['Tech', /^(tech|ai|science|openai|space)$/],
  ['Culture', /^(pop-culture|culture|movies|music|celebrities|awards)$/],
  ['World', /^(world|geopolitics|middle-east|ukraine|china|weather|climate)$/],
];

export function polymarketCategory(tags: { slug?: string }[] | undefined): Category {
  const slugs = (tags ?? []).map(t => String(t.slug ?? '').toLowerCase());
  return TAGS.find(([, re]) => slugs.some(s => re.test(s)))?.[0] ?? 'Other';
}

const KALSHI_CATEGORY: Record<string, Category> = {
  Politics: 'Politics', Elections: 'Politics', Economics: 'Economy', Financials: 'Economy', Companies: 'Economy',
  Crypto: 'Crypto', Sports: 'Sports', 'Science and Technology': 'Tech', Entertainment: 'Culture', Mentions: 'Culture',
  Social: 'Culture', World: 'World', 'Climate and Weather': 'World', Health: 'World', Transportation: 'World',
};
export const kalshiCategory = (c: unknown): Category => KALSHI_CATEGORY[String(c)] ?? 'Other';

function polymarketOutcomes(event: any): Outcome[] {
  // Once a game is decided only leftover side bets stay open, which would read as the result
  if ((event.markets ?? []).some((m: any) => m.slug === event.slug && m.closed === true)) return [];
  const open = (event.markets ?? []).filter((m: any) => m.closed !== true && m.active !== false && m.slug);
  const valid = open.filter((m: any) => jsonArray(m.outcomePrices).some(p => num(p) > 0));
  // Games list hundreds of prop markets; the one named after the event is the winner market
  const main = valid.find((m: any) => m.slug === event.slug) ?? (valid.length === 1 ? valid[0] : null);
  const row = (m: any, index: number, label: string): Outcome => ({
    key: `${m.slug}:${index}`,
    marketId: m.slug,
    outcomeIndex: index,
    label,
    question: index === 0 && label === 'Yes' ? m.question ?? event.title : `${m.question ?? event.title}`,
    price: num(jsonArray(m.outcomePrices)[index]),
    // Gamma reports the first outcome's change; the other side moves the opposite way
    change24h: typeof m.oneDayPriceChange === 'number' ? (index === 0 ? m.oneDayPriceChange : -m.oneDayPriceChange) : null,
    tokenId: jsonArray(m.clobTokenIds)[index],
  });

  if (main) {
    const labels = jsonArray(main.outcomes);
    if (labels[0] === 'Yes') return [row(main, 0, 'Yes')];
    return labels.map((label, i) => row(main, i, label));
  }
  return valid
    .map((m: any) => row(m, 0, m.groupItemTitle || m.question || 'Yes'))
    .sort((a: Outcome, b: Outcome) => b.price - a.price);
}

export function normalizePolymarketEvent(event: any): MarketEvent | null {
  const outcomes = polymarketOutcomes(event);
  if (!event?.slug || !event.title || event.closed === true || outcomes.length === 0) return null;
  return {
    platform: 'polymarket',
    id: event.slug,
    title: event.title,
    image: event.image || event.icon || null,
    category: polymarketCategory(event.tags),
    volume24h: num(event.volume24hr),
    volume: num(event.volume),
    endDate: event.endDate ?? null,
    outcomes,
    outcomeCount: outcomes.length,
  };
}

export function polymarketDetail(event: any): MarketEventDetail | null {
  const base = normalizePolymarketEvent(event);
  if (!base) return null;
  return { ...base, rules: String(event.description ?? ''), sourceUrl: `https://polymarket.com/event/${event.slug}` };
}

/** Accepts market objects from both the public API and Kalshi's site search */
function kalshiOutcomes(markets: any[], eventTitle: string): Outcome[] {
  const open = markets.filter(m => !m.result && !['closed', 'settled', 'finalized', 'determined'].includes(String(m.status ?? 'active')));
  return open
    .map((m): Outcome => {
      const bid = num(m.yes_bid_dollars);
      const last = num(m.last_price_dollars);
      const previous = num(m.previous_price_dollars);
      const label = String(m.yes_sub_title ?? m.yes_subtitle ?? '').trim();
      return {
        key: m.ticker,
        marketId: m.ticker,
        outcomeIndex: 0,
        label: open.length === 1 ? 'Yes' : label || m.title || m.ticker,
        question: open.length === 1 ? eventTitle : label ? `${eventTitle} — ${label}` : m.title ?? eventTitle,
        price: m.yes_bid_dollars !== undefined ? bid : last,
        change24h: last > 0 && previous > 0 ? last - previous : null,
      };
    })
    .sort((a, b) => b.price - a.price);
}

const kalshiImage = (series: string) => `https://assets.kalshi.com/series-images-webp/${encodeURIComponent(series)}.webp`;

export function normalizeKalshiSearchEvent(e: any): MarketEvent | null {
  if (!e?.event_ticker || !e.event_title) return null;
  const outcomes = kalshiOutcomes(e.markets ?? [], e.event_title);
  if (outcomes.length === 0) return null;
  return {
    platform: 'kalshi',
    id: e.event_ticker,
    title: e.event_title,
    image: e.series_ticker ? kalshiImage(e.series_ticker) : null,
    category: kalshiCategory(e.category),
    volume24h: num(e.recent_volume),
    volume: num(e.total_volume),
    endDate: e.markets?.[0]?.close_ts ?? null,
    outcomes,
    outcomeCount: outcomes.length,
  };
}

export function kalshiDetail(e: any): MarketEventDetail | null {
  if (!e?.event_ticker || !e.title) return null;
  const markets: any[] = e.markets ?? [];
  const outcomes = kalshiOutcomes(markets, e.title);
  if (outcomes.length === 0) return null;
  const sum = (key: string) => markets.reduce((total, m) => total + num(m[key]), 0);
  return {
    platform: 'kalshi',
    id: e.event_ticker,
    title: e.title,
    image: e.series_ticker ? kalshiImage(e.series_ticker) : null,
    category: kalshiCategory(e.category),
    volume24h: sum('volume_24h_fp'),
    volume: sum('volume_fp'),
    endDate: markets[0]?.close_time ?? null,
    outcomes,
    outcomeCount: outcomes.length,
    rules: [markets[0]?.rules_primary, markets[0]?.rules_secondary].map(r => String(r ?? '').trim()).filter(Boolean).join('\n\n'),
    seriesTicker: e.series_ticker,
    sourceUrl: `https://kalshi.com/markets/${String(e.series_ticker ?? e.event_ticker).toLowerCase()}`,
  };
}

/** Evenly thins a series, always keeping the first and last points */
export function downsample(points: PricePoint[], max = 240): PricePoint[] {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]);
}

/** Alternates platforms so neither one buries the other */
export function interleave<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}
