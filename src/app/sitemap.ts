import type { MetadataRoute } from 'next';
import { getTrendingEvents } from '../lib/markets/server';
import { marketPath, type MarketEvent } from '../lib/markets/types';

export const revalidate = 3600;

const BASE = 'https://www.marketping.ai';
const CONTENT_UPDATED = new Date('2026-12-24');
const LEGAL_UPDATED = new Date('2026-06-06');
const MIN_REMAINING = 7 * 86_400_000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const events = await getTrendingEvents().catch((): MarketEvent[] => []);
  // Skip markets that will have ended before a search engine gets to them
  const lasting = events.filter(e => e.endDate && Date.parse(e.endDate) - now.getTime() > MIN_REMAINING);

  const page = (path: string, priority: number, lastModified = CONTENT_UPDATED): MetadataRoute.Sitemap[number] =>
    ({ url: `${BASE}${path}`, lastModified, priority });

  return [
    page('', 1, now),
    page('/markets', 0.9, now),
    page('/kalshi-alerts', 0.9),
    page('/polymarket-alerts', 0.9),
    page('/prediction-market-alerts', 0.9),
    page('/telegram-prediction-market-alerts', 0.8),
    page('/discord-prediction-market-alerts', 0.8),
    page('/prediction-market-webhook-alerts', 0.8),
    page('/pricing', 0.8),
    ...lasting.map(e => page(marketPath(e), 0.6, now)),
    page('/privacy', 0.2, LEGAL_UPDATED),
    page('/terms', 0.2, LEGAL_UPDATED),
  ];
}
