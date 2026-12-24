export type Platform = 'kalshi' | 'polymarket';

/** One line a visitor can watch: a market, or one side of a head-to-head market. */
export interface Outcome {
  key: string;
  /** What a workflow node stores: Kalshi ticker or Polymarket market slug */
  marketId: string;
  outcomeIndex: number;
  label: string;
  question: string;
  /** 0–1. Read the same way the alert engine reads it, so targets match what users see. */
  price: number;
  change24h: number | null;
  /** Polymarket outcome token, for price history */
  tokenId?: string;
}

export interface MarketEvent {
  platform: Platform;
  id: string;
  title: string;
  image: string | null;
  category: Category;
  volume24h: number;
  /** Polymarket reports dollars, Kalshi reports contracts */
  volume: number;
  endDate: string | null;
  outcomes: Outcome[];
  /** How many outcomes are open, when `outcomes` is a preview */
  outcomeCount: number;
}

export interface MarketEventDetail extends MarketEvent {
  rules: string;
  /** Needed for Kalshi price history */
  seriesTicker?: string;
  sourceUrl: string;
}

export interface PricePoint { t: number; p: number }

export const CATEGORIES = ['Politics', 'Economy', 'Crypto', 'Sports', 'Tech', 'Culture', 'World'] as const;
export type Category = (typeof CATEGORIES)[number] | 'Other';

export const RANGES = ['1D', '1W', '1M', 'ALL'] as const;
export type Range = (typeof RANGES)[number];

export function marketPath(event: Pick<MarketEvent, 'platform' | 'id'>): string {
  return `/markets/${event.platform}/${encodeURIComponent(event.id.toLowerCase())}`;
}

/** 0.105 → "10.5¢", 0.42 → "42¢" */
export function formatCents(price: number): string {
  const cents = Math.round(price * 1000) / 10;
  return `${Number.isInteger(cents) ? cents : cents.toFixed(1)}¢`;
}

/** Whole-number chance, without claiming 0% or 100% on an open market */
export function formatChance(price: number): string {
  const pct = price * 100;
  if (pct > 0 && pct < 1) return '<1%';
  if (pct > 99 && pct < 100) return '>99%';
  return `${Math.round(pct)}%`;
}

export function formatVolume(event: Pick<MarketEvent, 'platform' | 'volume'>): string {
  const v = event.volume;
  const short = v >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : `${Math.round(v)}`;
  return event.platform === 'polymarket' ? `$${short} traded` : `${short} contracts`;
}
