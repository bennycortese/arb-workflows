import { describe, expect, it } from 'vitest';
import { downsample, kalshiDetail, normalizeKalshiSearchEvent, normalizePolymarketEvent } from '../../src/lib/markets/normalize';
import { formatCents, formatChance, marketPath } from '../../src/lib/markets/types';
import { buildAlertWorkflow, defaultTarget, directionFor } from '../../src/markets/alertDraft';
import { marketSearchQuery } from '../../src/lib/marketInput';
import { createNode } from '../../src/atoms';

const polyMarket = (slug: string, prices: string[], extra = {}) => ({
  slug, question: `Q ${slug}`, outcomes: '["Yes", "No"]', outcomePrices: JSON.stringify(prices),
  clobTokenIds: '["11", "22"]', active: true, closed: false, oneDayPriceChange: 0.03, ...extra,
});
const polyEvent = (markets: any[], extra = {}) => ({ slug: 'ev', title: 'Event', tags: [{ slug: 'fed' }], markets, ...extra });

describe('Polymarket events', () => {
  it('ranks open outcomes and drops closed ones', () => {
    const event = normalizePolymarketEvent(polyEvent([
      polyMarket('a', ['0.1', '0.9'], { groupItemTitle: 'Low' }),
      polyMarket('b', ['0.7', '0.3'], { groupItemTitle: 'High' }),
      polyMarket('c', ['1', '0'], { groupItemTitle: 'Done', closed: true }),
    ]))!;
    expect(event.outcomes.map(o => o.label)).toEqual(['High', 'Low']);
    expect(event.outcomes[0]).toMatchObject({ marketId: 'b', outcomeIndex: 0, price: 0.7, tokenId: '11' });
    expect(event.category).toBe('Economy');
  });

  it('shows both teams of a game instead of its prop markets', () => {
    const event = normalizePolymarketEvent(polyEvent([
      polyMarket('ev-total-200', ['0.5', '0.5']),
      polyMarket('ev', ['0.6', '0.4'], { outcomes: '["Jazz", "Knicks"]' }),
    ]))!;
    expect(event.outcomes.map(o => [o.label, o.outcomeIndex, o.price, o.change24h])).toEqual([['Jazz', 0, 0.6, 0.03], ['Knicks', 1, 0.4, -0.03]]);
  });

  it('hides a finished game even if side bets are still open', () => {
    expect(normalizePolymarketEvent(polyEvent([
      polyMarket('ev', ['1', '0'], { closed: true }),
      polyMarket('ev-total-200', ['0.9', '0.1']),
    ]))).toBeNull();
  });

  it('returns null when nothing is open', () => {
    expect(normalizePolymarketEvent(polyEvent([]))).toBeNull();
    expect(normalizePolymarketEvent(polyEvent([polyMarket('a', ['0.5', '0.5'])], { closed: true }))).toBeNull();
  });
});

describe('Kalshi events', () => {
  it('uses the bid, like the alert engine, and skips settled markets', () => {
    const event = kalshiDetail({
      event_ticker: 'KXFED-27JAN', series_ticker: 'KXFED', title: 'Fed?', category: 'Economics',
      markets: [
        { ticker: 'KXFED-27JAN-A', yes_sub_title: 'Hold', yes_bid_dollars: '0.1000', last_price_dollars: '0.1200', previous_price_dollars: '0.1000', status: 'active', volume_fp: '5.00' },
        { ticker: 'KXFED-27JAN-B', yes_sub_title: 'Hike', yes_bid_dollars: '0.8700', last_price_dollars: '0.8800', status: 'active', volume_fp: '7.00' },
        { ticker: 'KXFED-27JAN-C', yes_sub_title: 'Cut', yes_bid_dollars: '0.5000', status: 'finalized', result: 'no' },
      ],
    })!;
    expect(event.outcomes.map(o => [o.label, o.price])).toEqual([['Hike', 0.87], ['Hold', 0.1]]);
    expect(event.outcomes[1].change24h).toBeCloseTo(0.02);
    expect(event.volume).toBe(12);
    expect(marketPath(event)).toBe('/markets/kalshi/kxfed-27jan');
  });

  it('reads the site search format', () => {
    const event = normalizeKalshiSearchEvent({
      event_ticker: 'KXBTC-1', series_ticker: 'KXBTC', event_title: 'Bitcoin?', category: 'Crypto', total_volume: 9,
      markets: [{ ticker: 'KXBTC-1-T', yes_subtitle: 'Above', yes_bid_dollars: '0.4000', result: '' }],
    })!;
    expect(event).toMatchObject({ id: 'KXBTC-1', category: 'Crypto', outcomeCount: 1 });
    expect(event.outcomes[0]).toMatchObject({ label: 'Yes', price: 0.4 });
  });
});

describe('alert ticket', () => {
  it('works out the direction from the target', () => {
    expect(directionFor(0.42, 50)).toBe('above');
    expect(directionFor(0.42, 40)).toBe('below');
    expect(directionFor(0.42, 42)).toBeNull();
  });

  it('never suggests a target that is already reached or out of range', () => {
    for (let c = 0; c <= 100; c += 0.5) {
      const target = defaultTarget(c / 100);
      expect(target).toBeGreaterThanOrEqual(1);
      expect(target).toBeLessThanOrEqual(99);
      expect(directionFor(c / 100, target)).not.toBeNull();
    }
  });

  it('builds a connected workflow for the chosen outcome', () => {
    const outcome = { key: 'm:1', marketId: 'm', outcomeIndex: 1, label: 'Knicks', question: 'Q', price: 0.4, change24h: null };
    const wf = buildAlertWorkflow({
      platform: 'polymarket', title: 'Jazz vs. Knicks', outcome, targetCents: 5, direction: 'below',
      delivery: { type: 'email', toEmail: 'a@b.co' }, enabled: true, createNode, id: 'wf',
    });
    expect(wf.nodes[0].config).toMatchObject({ marketSlug: 'm', outcomeIndex: '1', priceThreshold: '0.05', direction: 'below' });
    expect(wf.nodes[1].config).toMatchObject({ toEmail: 'a@b.co' });
    expect(wf.edges).toEqual([expect.objectContaining({ source: wf.nodes[0].id, target: wf.nodes[1].id })]);
    expect(wf.name).toBe('Drops to 5¢: Knicks, Jazz vs. Knicks');
  });
});

describe('formatting', () => {
  it('keeps half cents and never calls an open market certain', () => {
    expect(formatCents(0.105)).toBe('10.5¢');
    expect(formatCents(0.42)).toBe('42¢');
    expect(formatChance(0.004)).toBe('<1%');
    expect(formatChance(0.996)).toBe('>99%');
  });
  it('downsamples without losing the ends', () => {
    const points = Array.from({ length: 1000 }, (_, i) => ({ t: i, p: 0.5 }));
    const thin = downsample(points, 100);
    expect([thin.length, thin[0].t, thin[99].t]).toEqual([100, 0, 999]);
  });
});

describe('search input', () => {
  it.each([
    ['https://kalshi.com/markets/kxfeddecision/fed-meeting/kxfeddecision-27jan', 'kxfeddecision-27jan'],
    ['https://www.kalshi.com/markets/kxfeddecision/fed-meeting?x=1', 'kxfeddecision'],
    ['https://kalshi.com/events/KXFEDDECISION-27JAN', 'KXFEDDECISION-27JAN'],
    ['https://polymarket.com/event/fed-decision-in-january?tid=1', 'fed decision in january'],
    ['  fed rate ', 'fed rate'],
  ])('turns %s into a query', (input, query) => {
    expect(marketSearchQuery(input)).toBe(query);
  });
});
