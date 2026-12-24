import { NextRequest, NextResponse } from 'next/server';
import { getPriceHistory, type HistoryQuery } from '../../../../lib/markets/server';
import { RANGES, type Range } from '../../../../lib/markets/types';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const range = params.get('range') as Range;
  if (!RANGES.includes(range)) return NextResponse.json({ error: 'Unknown range' }, { status: 400 });

  const tokenId = params.get('token');
  const seriesTicker = params.get('series');
  const ticker = params.get('ticker');
  const query: HistoryQuery | null = tokenId
    ? { platform: 'polymarket', tokenId }
    : seriesTicker && ticker ? { platform: 'kalshi', seriesTicker, ticker } : null;
  if (!query) return NextResponse.json({ error: 'Missing market' }, { status: 400 });

  try {
    return NextResponse.json(
      { points: await getPriceHistory(query, range) },
      { headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600' } },
    );
  } catch {
    return NextResponse.json({ error: 'Price history is unavailable right now' }, { status: 502 });
  }
}
