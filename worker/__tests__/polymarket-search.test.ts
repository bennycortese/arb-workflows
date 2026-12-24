import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock('@clerk/nextjs/server', () => ({ auth: mocks.auth }));

import { NextRequest } from 'next/server';
import { GET } from '../../src/app/api/polymarket/search/route';

function search(q: string) {
  return GET(new NextRequest(
    `https://www.marketping.ai/api/polymarket/search?q=${encodeURIComponent(q)}`,
  ));
}

function stubGamma(responses: { events?: unknown; markets?: unknown; search?: unknown; searchStatus?: number }) {
  const fetchMock = vi.fn(async (input: string | URL) => {
    const { pathname } = new URL(String(input));
    if (pathname === '/public-search') {
      return Response.json(responses.search ?? { events: null }, { status: responses.searchStatus ?? 200 });
    }
    if (pathname === '/events') return Response.json(responses.events ?? []);
    if (pathname === '/markets') return Response.json(responses.markets ?? []);
    throw new Error(`Unexpected path ${pathname}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('GET /api/polymarket/search', () => {
  beforeEach(() => mocks.auth.mockResolvedValue({ userId: 'user-1' }));
  afterEach(() => vi.unstubAllGlobals());

  it('searches text through public-search and leaves out ended markets', async () => {
    const fetchMock = stubGamma({
      search: { events: [
        { markets: [{ slug: 'btc-100k', closed: false }, { slug: 'btc-50k', closed: true }] },
        { markets: [{ slug: 'btc-200k', closed: false }] },
      ] },
    });

    const body = await (await search('bitcoin price')).json();

    expect(body.markets.map((m: { slug: string }) => m.slug)).toEqual(['btc-100k', 'btc-200k']);
    const url = new URL(String(fetchMock.mock.calls.at(-1)![0]));
    expect(url.pathname).toBe('/public-search');
    expect(url.searchParams.get('q')).toBe('bitcoin price');
  });

  it('resolves a pasted event URL without a text search', async () => {
    const fetchMock = stubGamma({
      events: [{ markets: [{ slug: 'a', closed: false }, { slug: 'b', closed: true }] }],
    });

    const body = await (await search('https://polymarket.com/event/my-event')).json();

    expect(body.markets).toEqual([{ slug: 'a', closed: false }]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('returns no markets when nothing matches', async () => {
    stubGamma({ search: { events: null } });
    expect(await (await search('zzzz')).json()).toEqual({ markets: [] });
  });

  it('reports a failed search instead of claiming there are no results', async () => {
    stubGamma({ search: {}, searchStatus: 400 });
    const response = await search('bitcoin');
    expect(response.status).toBe(500);
    expect((await response.json()).error).toContain('Polymarket search failed (400)');
  });
});
