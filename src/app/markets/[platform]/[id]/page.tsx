import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getEvent, getPriceHistory, getTrendingEvents, type HistoryQuery } from '../../../../lib/markets/server';
import { formatCents, formatChance, formatVolume, marketPath, type MarketEvent, type MarketEventDetail } from '../../../../lib/markets/types';
import { EventCard } from '../../../../markets/EventCard';
import { MarketView } from '../../../../markets/MarketView';
import { PlatformTag } from '../../../../markets/PlatformTag';
import { Thumb } from '../../../../markets/Thumb';
import { JsonLd } from '../../../../site/JsonLd';
import { SiteFooter } from '../../../../site/SiteFooter';
import { SiteHeader } from '../../../../site/SiteHeader';

export const revalidate = 60;
// Pages are built on first visit, then refreshed in the background
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ platform: string; id: string }> };

const PLATFORM_NAME = { kalshi: 'Kalshi', polymarket: 'Polymarket' } as const;
const DAY = 86_400_000;

async function load(params: Props['params']): Promise<MarketEventDetail | null> {
  const { platform, id } = await params;
  if (platform !== 'kalshi' && platform !== 'polymarket') return null;
  return getEvent(platform, decodeURIComponent(id));
}

const endsIn = (event: MarketEvent) => (event.endDate ? Date.parse(event.endDate) - Date.now() : Infinity);

function summary(event: MarketEventDetail): string {
  const [first, second] = event.outcomes;
  const name = PLATFORM_NAME[event.platform];
  if (!second) return `${name} traders put this at ${formatChance(first.price)}.`;
  return `On ${name}, ${first.label} leads at ${formatChance(first.price)}, ahead of ${second.label} at ${formatChance(second.price)}.`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await load(params);
  if (!event) return { title: 'Market not found', robots: { index: false } };
  const title = `${event.title} Live Odds & Alerts`;
  const description = `${summary(event)} See the ${PLATFORM_NAME[event.platform]} price chart and set a free alert for the price you care about.`;
  return {
    title,
    description,
    alternates: { canonical: marketPath(event) },
    openGraph: { title, description, url: marketPath(event) },
    twitter: { card: 'summary_large_image', title, description },
    // Markets about to end would be dead results by the time they ranked
    robots: { index: endsIn(event) > 2 * DAY, follow: true },
  };
}

function historyQuery(event: MarketEventDetail): HistoryQuery | null {
  const top = event.outcomes[0];
  if (event.platform === 'polymarket') return top.tokenId ? { platform: 'polymarket', tokenId: top.tokenId } : null;
  return event.seriesTicker ? { platform: 'kalshi', seriesTicker: event.seriesTicker, ticker: top.marketId } : null;
}

export default async function MarketPage({ params }: Props) {
  const event = await load(params);
  if (!event) notFound();

  const query = historyQuery(event);
  const [history, trending] = await Promise.all([
    query ? getPriceHistory(query, '1W').catch(() => []) : [],
    getTrendingEvents().catch((): MarketEvent[] => []),
  ]);
  const others = trending.filter(e => e.id !== event.id);
  const related = [...others.filter(e => e.category === event.category), ...others.filter(e => e.category !== event.category)].slice(0, 3);
  const name = PLATFORM_NAME[event.platform];
  const url = `https://www.marketping.ai${marketPath(event)}`;
  const rules = event.rules.length > 420 ? `${event.rules.slice(0, 420).replace(/\s+\S*$/, '')}…` : event.rules;
  const top = event.outcomes[0];

  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'WebPage', name: event.title, url, description: summary(event), isPartOf: { '@id': 'https://www.marketping.ai/#website' } },
          { '@type': 'BreadcrumbList', itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Markets', item: 'https://www.marketping.ai/markets' },
            { '@type': 'ListItem', position: 2, name: event.title, item: url },
          ] },
        ],
      }} />
      <SiteHeader />
      <main className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6">
        <nav aria-label="Breadcrumb" className="text-sm text-white/60"><Link href="/markets" className="hover:text-white">← All markets</Link></nav>
        <div className="mt-5 flex items-start gap-4">
          <Thumb src={event.image} title={event.title} size={56} />
          <div className="min-w-0">
            <h1 className="text-balance text-2xl font-bold tracking-tight text-white md:text-3xl">{event.title}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/60">
              <PlatformTag platform={event.platform} />
              <span className="tabular-nums">{formatVolume(event)}</span>
              {event.endDate && (
                <span>Ends {new Date(event.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })}</span>
              )}
            </p>
          </div>
        </div>

        <MarketView event={event} initialHistory={history} />

        <section className="mt-14 grid gap-10 md:grid-cols-2">
          <div>
            <h2 className="text-lg font-bold text-white">What the price means</h2>
            <p className="mt-3 text-sm leading-7 text-white/70">
              {summary(event)} A price of {formatCents(top.price)} means traders are paying {formatCents(top.price)} for a contract that
              pays $1 if {top.label === 'Yes' ? 'it happens' : `the answer is ${top.label}`}, so the price reads as a rough probability.
            </p>
            <p className="mt-3 text-sm leading-7 text-white/70">
              Set an alert above and MarketPing watches the {name} price for you. You get one message when it reaches your target, and another
              only if it moves away and comes back.
            </p>
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">How this market resolves</h2>
            {rules && <p className="mt-3 whitespace-pre-line text-sm leading-7 text-white/70">{rules}</p>}
            <a href={event.sourceUrl} target="_blank" rel="noopener nofollow" className="mt-3 inline-block text-sm font-medium text-cyan-400 hover:text-cyan-300">
              Read the full rules on {name}
            </a>
          </div>
        </section>

        {related.length > 0 && (
          <section className="mt-14">
            <h2 className="text-lg font-bold text-white">More markets to watch</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {related.map(e => <EventCard key={`${e.platform}:${e.id}`} event={e} />)}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
