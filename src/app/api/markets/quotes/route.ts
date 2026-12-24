import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { getQuote, type Quote } from '../../../../lib/markets/server';

const MAX_QUOTES = 40;

/** POST { items: [{ platform, id, outcomeIndex }] } → { quotes: { "platform:id:index": Quote } } */
export async function POST(request: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const items: any[] = Array.isArray(body?.items) ? body.items.slice(0, MAX_QUOTES) : [];
  const quotes: Record<string, Quote> = {};
  await Promise.all(items.map(async item => {
    if ((item?.platform !== 'kalshi' && item?.platform !== 'polymarket') || typeof item.id !== 'string') return;
    const index = Number.parseInt(String(item.outcomeIndex ?? 0), 10) || 0;
    try {
      const quote = await getQuote(item.platform, item.id, index);
      if (quote) quotes[`${item.platform}:${item.id}:${index}`] = quote;
    } catch (error) {
      console.error('[quotes]', item.platform, item.id, error instanceof Error ? error.message : error);
    }
  }));
  return NextResponse.json({ quotes });
}
