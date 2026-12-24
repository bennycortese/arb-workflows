import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeMarketIdentifier } from '../../../../lib/marketInput';
import { fetchWithRetry } from '../../../../lib/retry';

const BASE = 'https://api.elections.kalshi.com/trade-api/v2';
const SEARCH = 'https://api.elections.kalshi.com/v1/search/series';

async function kalshiFetch(url: string, apiKey: string | null) {
  return fetchWithRetry(url, {
    signal: AbortSignal.timeout(8000),
    headers: {
      accept: 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
  });
}

// Looks like a ticker/event slug: all caps, contains dashes, no spaces
function looksLikeTicker(q: string) {
  return /^[A-Z0-9][A-Z0-9\-]+$/.test(q.trim().toUpperCase()) && q.includes('-');
}

// Kalshi URL slugs often concatenate event ticker + outcome code without a separating dash.
// e.g. kxncaambgame-26jan17bulmd → event: KXNCAAMBGAME-26JAN17, outcome: BULMD
// Detect by finding a date-like segment (\d{2}[A-Z]{3}\d{2}) followed by trailing letters.
function extractEventTicker(ticker: string): string | null {
  const m = ticker.match(/^(.+\d{2}[A-Z]{3}\d{2})([A-Z]{2,})$/);
  return m ? m[1] : null;
}

async function tryEventTicker(eventTicker: string, apiKey: string | null): Promise<any[] | null> {
  const url = new URL(`${BASE}/markets`);
  url.searchParams.set('event_ticker', eventTicker);
  // No status filter — user may paste a ticker for a settled/closed market
  url.searchParams.set('limit', '1000');
  const res = await kalshiFetch(url.toString(), apiKey);
  if (!res.ok) return null;
  const data = await res.json();
  const markets: any[] = data.markets || [];
  if (markets.length === 0) return null;

  const statusRank: Record<string, number> = {
    open: 0,
    active: 0,
    initialized: 1,
    inactive: 2,
    closed: 3,
    settled: 4,
    finalized: 4,
  };

  return markets
    .sort((a, b) => {
      const aRank = statusRank[String(a.status).toLowerCase()] ?? 2;
      const bRank = statusRank[String(b.status).toLowerCase()] ?? 2;
      return aRank - bRank;
    });
}

export async function GET(request: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const q = normalizeMarketIdentifier(
      request.nextUrl.searchParams.get('q') || '',
    );
    const apiKey = request.headers.get('x-kalshi-api-key');

    if (!q) return NextResponse.json({ markets: [] });

    const qUpper = q.toUpperCase();

    // Strategy 1: if query looks like a ticker, try multiple forms
    if (looksLikeTicker(q)) {
      // 1a. Direct market fetch (exact ticker as typed)
      const directRes = await kalshiFetch(`${BASE}/markets/${qUpper}`, apiKey);
      if (directRes.ok) {
        const directData = await directRes.json();
        if (directData.market) return NextResponse.json({ markets: [directData.market] });
      }

      // 1b. Kalshi URL slugs concatenate event+outcome without a dash between them.
      //     e.g. kxncaambgame-26jan17bulmd → real ticker KXNCAAMBGAME-26JAN17-BULMD
      //     Detect date segment and re-insert the missing dash.
      const extracted = extractEventTicker(qUpper);
      if (extracted) {
        const suffix = qUpper.slice(extracted.length); // e.g. "BULMD"
        const rehydrated = `${extracted}-${suffix}`;   // KXNCAAMBGAME-26JAN17-BULMD
        const rehydratedRes = await kalshiFetch(`${BASE}/markets/${rehydrated}`, apiKey);
        if (rehydratedRes.ok) {
          const rehydratedData = await rehydratedRes.json();
          if (rehydratedData.market) return NextResponse.json({ markets: [rehydratedData.market] });
        }

        // 1c. Fall back to all markets for that event
        const extractedMarkets = await tryEventTicker(extracted, apiKey);
        if (extractedMarkets) return NextResponse.json({ markets: extractedMarkets });
      }

      // 1d. Try as-is event_ticker (bare event tickers like KXNCAAMBGAME-26JAN17)
      const directEvent = await tryEventTicker(qUpper, apiKey);
      if (directEvent) return NextResponse.json({ markets: directEvent });
    }

    // Strategy 2: full-text search. /markets has no text search: it ignores `search`
    // and returns unrelated parlays, so use the endpoint behind kalshi.com's search box.
    const res = await kalshiFetch(`${SEARCH}?query=${encodeURIComponent(q)}&page_size=5`, null);
    if (!res.ok) {
      return NextResponse.json({ error: `Kalshi search failed (${res.status})` }, { status: 502 });
    }
    const data: { current_page?: any[] } = await res.json();
    const markets = (data.current_page ?? []).flatMap(event =>
      (event.markets ?? [])
        .filter((m: any) => !m.result)
        .map((m: any) => ({
          ticker: m.ticker,
          event_ticker: event.event_ticker,
          title: event.event_title,
          yes_sub_title: m.yes_subtitle,
          no_sub_title: m.no_subtitle,
          yes_bid: m.yes_bid,
          category: event.category,
        }))
        .sort((a: any, b: any) => (b.yes_bid ?? 0) - (a.yes_bid ?? 0)));
    return NextResponse.json({ markets: markets.slice(0, 60) });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
