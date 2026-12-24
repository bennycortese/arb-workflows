import { NextRequest, NextResponse } from 'next/server';
import { marketSearchQuery } from '../../../../lib/marketInput';
import { searchEvents } from '../../../../lib/markets/server';

export async function GET(request: NextRequest) {
  const q = marketSearchQuery((request.nextUrl.searchParams.get('q') ?? '').slice(0, 300)).slice(0, 200);
  if (q.length < 2) return NextResponse.json({ events: [] });
  try {
    return NextResponse.json(
      { events: await searchEvents(q.toLowerCase()) },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
    );
  } catch {
    return NextResponse.json({ error: 'Search is unavailable right now' }, { status: 502 });
  }
}
