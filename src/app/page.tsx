import type { Metadata } from 'next';
import LandingPage from '../LandingPage';
import { HOME_FAQS } from '../homeFaqs';
import { getTrendingEvents } from '../lib/markets/server';
import type { MarketEvent } from '../lib/markets/types';
import { JsonLd } from '../site/JsonLd';

export const revalidate = 300;
export const metadata: Metadata = { alternates: { canonical: '/' } };

const SITE = 'https://www.marketping.ai';
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'MarketPing', url: SITE, logo: `${SITE}/apple-icon` },
    {
      '@type': 'WebSite', '@id': `${SITE}/#website`, url: SITE, name: 'MarketPing', alternateName: 'MarketPing AI',
      description: 'Kalshi and Polymarket price alerts.', publisher: { '@id': `${SITE}/#organization` },
    },
    {
      '@type': 'SoftwareApplication', '@id': `${SITE}/#software`, name: 'MarketPing', url: SITE,
      isPartOf: { '@id': `${SITE}/#website` },
      applicationCategory: 'FinanceApplication', operatingSystem: 'Web',
      description: 'Price alerts for Kalshi and Polymarket markets, sent to Telegram, Discord, Slack, email, SMS or a webhook.',
      offers: { '@type': 'AggregateOffer', lowPrice: '0', highPrice: '149', priceCurrency: 'USD', offerCount: '3' },
    },
    {
      '@type': 'FAQPage',
      mainEntity: HOME_FAQS.map(f => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
    },
  ],
};

/** A varied first screen: at most two per category, and games change too fast to lead with */
function featured(events: MarketEvent[]): MarketEvent[] {
  const seen = new Map<string, number>();
  return events.filter(e => {
    const count = seen.get(e.category) ?? 0;
    if (count >= (e.category === 'Sports' ? 1 : 2)) return false;
    seen.set(e.category, count + 1);
    return true;
  }).slice(0, 6);
}

export default async function Page() {
  const events = await getTrendingEvents().catch((): MarketEvent[] => []);
  return (
    <>
      <JsonLd data={structuredData} />
      <LandingPage events={featured(events)} />
    </>
  );
}
