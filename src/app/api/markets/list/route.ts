import { NextResponse } from 'next/server';
import { getTrendingEvents } from '../../../../lib/markets/server';

export const revalidate = 120;

export async function GET() {
  try {
    return NextResponse.json({ events: await getTrendingEvents() });
  } catch {
    return NextResponse.json({ error: 'Market data is unavailable right now' }, { status: 502 });
  }
}
