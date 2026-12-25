import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PolymarketWSManager } from '../polymarket-ws';
import { notify } from '../notifier';

vi.mock('../notifier', () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}));

const { FakeWebSocket } = vi.hoisted(() => {
  class FakeWebSocket {
    static OPEN = 1;
    static instances: FakeWebSocket[] = [];
    readyState = 0;
    sent: string[] = [];
    private handlers: Record<string, (arg?: any) => void> = {};
    constructor(public url: string) { FakeWebSocket.instances.push(this); }
    on(event: string, fn: (arg?: any) => void) { this.handlers[event] = fn; }
    send(data: string) { this.sent.push(data); }
    open() { this.readyState = 1; this.handlers.open(); }
    close() { this.readyState = 3; this.handlers.close(); }
    receive(data: unknown) {
      this.handlers.message(Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)));
    }
    get json() { return this.sent.filter(s => s !== 'PING').map(s => JSON.parse(s)); }
  }
  return { FakeWebSocket };
});
vi.mock('ws', () => ({ default: FakeWebSocket }));

const mockNotify = vi.mocked(notify);

// ---- Fixtures: shapes and values captured from the live API on 2026-12-23 ------

const SLUG = 'nba-uta-nyk-2026-12-23';
const CONDITION = '0x012de38b28838b84d9dcd1596b07b8d6de000000000000000000000000000000';
const TOKEN_0 = '533391414618208014425364390948465743474423060522857273882223297380564860928';
const TOKEN_1 = '533391414618208014425364390948465743474423060522857273882223297380564860929';
const EPOCH = '371564ca-edde-4579-80fc-a75df4de108f';

const gammaMarket = {
  conditionId: CONDITION,
  slug: SLUG,
  question: 'Jazz vs. Knicks',
  outcomes: '["Jazz", "Knicks"]',
  outcomePrices: '["0.485", "0.515"]',
  clobTokenIds: JSON.stringify([TOKEN_0, TOKEN_1]),
};

const level = (price: string) => ({ price, size: '100' });

// Snapshots arrive in an array, both sides ordered worst → best
function book(assetId: string, bids: string[], asks: string[]) {
  return [{
    epoch: EPOCH, seq: 235705, market: CONDITION, asset_id: assetId, timestamp: '1798075677142', hash: '',
    bids: bids.map(level), asks: asks.map(level),
    tick_size: '0.01', event_type: 'book', last_trade_price: '0.480', version: 'v2',
  }];
}
const jazzBook = book(TOKEN_0, ['0.01', '0.02', '0.47', '0.48'], ['0.99', '0.98', '0.5', '0.49']);

// Deltas arrive as an object carrying both outcomes
function priceChange(bid0: string, ask0: string, bid1: string, ask1: string) {
  return {
    market: CONDITION,
    price_changes: [
      { asset_id: TOKEN_0, price: '0.03', size: '78025.08', side: 'BUY', hash: '', best_bid: bid0, best_ask: ask0, epoch: EPOCH, seq: 235706 },
      { asset_id: TOKEN_1, price: '0.97', size: '78025.08', side: 'SELL', hash: '', best_bid: bid1, best_ask: ask1, epoch: EPOCH, seq: 235706 },
    ],
    timestamp: '1798075680136',
    event_type: 'price_change',
  };
}

function makeWorkflow(config: Record<string, string> = {}, id = 'wf-1') {
  return {
    id,
    enabled: true,
    nodes: [{
      id: 'node-1',
      type: 'polymarket',
      config: { marketSlug: SLUG, outcomeIndex: '0', priceThreshold: '0.6', direction: 'above', ...config },
    }],
  };
}

// The rpc mock models claim_market_threshold's atomic crossing claim
function makeSupabase(...workflows: any[]) {
  const triggered = new Map<string, boolean>();
  return {
    rpc: vi.fn(async (_name: string, p: Record<string, any>) => {
      const claimed = p.p_in_zone && !triggered.get(p.p_workflow_id);
      triggered.set(p.p_workflow_id, p.p_in_zone);
      return { data: claimed, error: null };
    }),
    from: () => ({
      select: () => ({
        eq: (_col: string, id: string) => ({
          single: async () => ({ data: workflows.find(w => w.id === id) ?? null, error: null }),
        }),
      }),
    }),
  };
}

const mockFetch = vi.fn();
const flush = () => vi.advanceTimersByTimeAsync(0);
const prices = (supabase: ReturnType<typeof makeSupabase>) => supabase.rpc.mock.calls.map(([, p]) => p.p_price);

async function start(...workflows: any[]) {
  const supabase = makeSupabase(...workflows);
  const manager = new PolymarketWSManager(supabase as any);
  for (const wf of workflows) {
    const { marketSlug, outcomeIndex } = wf.nodes[0].config;
    manager.watch(marketSlug, wf.id, 'node-1', outcomeIndex);
  }
  await manager.connect();
  const ws = FakeWebSocket.instances.at(-1)!;
  ws.open();
  return { supabase, manager, ws };
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeWebSocket.instances = [];
  mockFetch.mockReset().mockImplementation(async () => new Response(JSON.stringify([gammaMarket])));
  vi.stubGlobal('fetch', mockFetch);
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---- Tests -------------------------------------------------------------------

describe('subscribing', () => {
  it('subscribes with the outcome token ID, not the condition ID', async () => {
    const { ws } = await start(makeWorkflow());
    expect(ws.json).toEqual([{ type: 'market', assets_ids: [TOKEN_0] }]);
  });

  it('subscribes to the token of the selected outcome', async () => {
    const { ws } = await start(makeWorkflow({ outcomeIndex: '1' }));
    expect(ws.json[0].assets_ids).toEqual([TOKEN_1]);
  });

  it('sends an initial message with nothing to watch, so the server keeps the connection', async () => {
    const { ws } = await start();
    expect(ws.json).toEqual([{ type: 'market', assets_ids: [] }]);
  });

  it('resolves and subscribes a slug added after connect, without reconnecting', async () => {
    const { ws, manager } = await start();
    manager.watch(SLUG, 'wf-1', 'node-1', '1');
    await flush();
    expect(ws.json[1]).toEqual({ operation: 'subscribe', assets_ids: [TOKEN_1] });
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it('retries a failed slug on the next watch() call', async () => {
    const { ws, manager } = await start();
    mockFetch.mockImplementationOnce(async () => new Response('[]'));
    manager.watch(SLUG, 'wf-1', 'node-1', '0');
    await flush();
    expect(ws.json).toHaveLength(1);
    manager.watch(SLUG, 'wf-1', 'node-1', '0');
    await flush();
    expect(ws.json[1]).toEqual({ operation: 'subscribe', assets_ids: [TOKEN_0] });
  });

  it('does not subscribe a workflow removed while its slug was resolving', async () => {
    const { ws, manager } = await start();
    manager.watch(SLUG, 'wf-1', 'node-1', '0');
    manager.unregisterWorkflow('wf-1');
    await flush();
    expect(ws.json).toHaveLength(1);
  });

  it('is idempotent across the periodic re-sync', async () => {
    const { ws, manager } = await start(makeWorkflow());
    manager.watch(SLUG, 'wf-1', 'node-1', '0');
    await flush();
    expect(ws.json).toHaveLength(1);
  });

  it('switches token when the outcome of a node changes', async () => {
    const { ws, manager } = await start(makeWorkflow());
    manager.watch(SLUG, 'wf-1', 'node-1', '1');
    expect(ws.json.slice(1)).toEqual([
      { operation: 'unsubscribe', assets_ids: [TOKEN_0] },
      { operation: 'subscribe', assets_ids: [TOKEN_1] },
    ]);
  });

  it('unsubscribes only when the last workflow on a token is removed', async () => {
    const { ws, manager } = await start(makeWorkflow(), makeWorkflow({}, 'wf-2'));
    manager.unregisterWorkflow('wf-1');
    expect(ws.json).toHaveLength(1);
    manager.unregisterWorkflow('wf-2');
    expect(ws.json[1]).toEqual({ operation: 'unsubscribe', assets_ids: [TOKEN_0] });
  });

  it('resubscribes everything after a reconnect', async () => {
    const { ws } = await start(makeWorkflow());
    ws.close();
    await vi.advanceTimersByTimeAsync(5000);
    const next = FakeWebSocket.instances[1];
    next.open();
    expect(next.json).toEqual([{ type: 'market', assets_ids: [TOKEN_0] }]);
  });

  it('sends PING every 10s and tolerates plain-text replies', async () => {
    const { ws } = await start(makeWorkflow());
    await vi.advanceTimersByTimeAsync(20_000);
    expect(ws.sent.filter(s => s === 'PING')).toHaveLength(2);
    ws.receive('PONG');
    ws.receive('INVALID OPERATION');
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe('prices', () => {
  it('uses the best (last) bid and ask of a book snapshot', async () => {
    const { ws, supabase } = await start(makeWorkflow());
    ws.receive(jazzBook);
    await flush();
    expect(prices(supabase)).toEqual([0.485]);
  });

  // Expected values are Gamma's outcomePrices for books of these shapes
  it.each([
    ['no asks', ['0.02', '0.03'], [], 0.515],
    ['no bids', [], ['0.99', '0.26'], 0.13],
    ['wide spread', ['0.06'], ['0.91'], 0.485],
  ])('matches the Gamma price with %s', async (_name, bids, asks, expected) => {
    const { ws, supabase } = await start(makeWorkflow());
    ws.receive(book(TOKEN_0, bids, asks));
    await flush();
    expect(prices(supabase)).toEqual([expected]);
  });

  it('ignores an empty book', async () => {
    const { ws, supabase } = await start(makeWorkflow());
    ws.receive(book(TOKEN_0, [], []));
    await flush();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('reads best_bid/best_ask from price_change, not the changed level', async () => {
    const { ws, supabase } = await start(makeWorkflow());
    ws.receive(priceChange('0.48', '0.49', '0.51', '0.52'));
    await flush();
    expect(prices(supabase)).toEqual([0.485]);
  });

  it('judges an outcome 1 alert against outcome 1', async () => {
    const { ws, supabase } = await start(makeWorkflow({ outcomeIndex: '1' }));
    ws.receive(priceChange('0.68', '0.70', '0.30', '0.32'));
    await flush();
    expect(prices(supabase)).toEqual([0.31]);
    expect(mockNotify).not.toHaveBeenCalled();

    ws.receive(priceChange('0.30', '0.32', '0.68', '0.70'));
    await flush();
    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify.mock.calls[0][2]).toBe(0.69);
    expect(mockNotify.mock.calls[0][4]).toBe('Jazz vs. Knicks (Knicks)');
  });

  it('does not touch the database when the mid price is unchanged', async () => {
    const { ws, supabase } = await start(makeWorkflow());
    ws.receive(jazzBook);
    ws.receive(priceChange('0.48', '0.49', '0.51', '0.52'));
    await flush();
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  });

  it('notifies once per crossing and re-arms after leaving the zone', async () => {
    const { ws } = await start(makeWorkflow());
    for (const [bid, ask] of [['0.60', '0.62'], ['0.61', '0.63'], ['0.50', '0.52'], ['0.60', '0.62']]) {
      ws.receive(priceChange(bid, ask, '0.38', '0.40'));
    }
    await flush();
    expect(mockNotify).toHaveBeenCalledTimes(2);
  });

  it('gives a workflow joining a streaming token the current price', async () => {
    const second = makeWorkflow({}, 'wf-2');
    const { ws, manager, supabase } = await start(makeWorkflow(), second);
    manager.unregisterWorkflow('wf-2');
    ws.receive(jazzBook);
    await flush();
    manager.watch(SLUG, 'wf-2', 'node-1', '0');
    await flush();
    expect(supabase.rpc.mock.calls.map(([, p]) => p.p_workflow_id)).toEqual(['wf-1', 'wf-2']);
  });

  it('ignores a price for an outcome the saved node no longer uses', async () => {
    const wf = makeWorkflow();
    const { ws, supabase } = await start(wf);
    wf.nodes[0].config.outcomeIndex = '1';
    ws.receive(jazzBook);
    await flush();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('keeps processing after an update throws', async () => {
    const { ws, supabase } = await start(makeWorkflow());
    supabase.rpc.mockRejectedValueOnce(new Error('network'));
    ws.receive(jazzBook);
    ws.receive(priceChange('0.60', '0.62', '0.38', '0.40'));
    await flush();
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });
});
