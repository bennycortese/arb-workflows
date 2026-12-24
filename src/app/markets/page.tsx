import type { Metadata } from 'next';
import { getTrendingEvents } from '../../lib/markets/server';
import { marketPath, type MarketEvent } from '../../lib/markets/types';
import { MarketsExplorer } from '../../markets/MarketsExplorer';
import { JsonLd } from '../../site/JsonLd';
import { SiteFooter } from '../../site/SiteFooter';
import { SiteHeader } from '../../site/SiteHeader';

export const revalidate = 120;

const description = 'Live odds for the most active Kalshi and Polymarket markets in one place. Compare politics, economy, crypto and sports markets, then set a free price alert.';

export const metadata: Metadata = {
  title: 'Live Kalshi & Polymarket Odds',
  description,
  alternates: { canonical: '/markets' },
  openGraph: { title: 'Live Kalshi & Polymarket Odds | MarketPing', description, url: '/markets' },
};

export default async function MarketsPage() {
  const events: MarketEvent[] = await getTrendingEvents().catch(() => []);
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Live Kalshi and Polymarket odds',
        url: 'https://www.marketping.ai/markets',
        description,
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: events.slice(0, 20).map((e, i) => ({
            '@type': 'ListItem', position: i + 1, name: e.title, url: `https://www.marketping.ai${marketPath(e)}`,
          })),
        },
      }} />
      <SiteHeader />
      <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">Live Kalshi and Polymarket odds</h1>
        <p className="mb-7 mt-3 max-w-2xl text-white/70">
          Find a market, pick a price, and we’ll tell you when it gets there.
        </p>
        <MarketsExplorer events={events} />
      </main>
      <SiteFooter />
    </div>
  );
}
