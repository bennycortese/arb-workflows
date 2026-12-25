"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PolymarketWSManager = void 0;
const ws_1 = __importDefault(require("ws"));
const delivery_1 = require("./delivery");
const market_title_1 = require("./market-title");
const notifier_1 = require("./notifier");
const retry_1 = require("./retry");
const WS_URL = 'wss://ws-subscriptions-clob.polymarket.com/ws/market';
const PING_INTERVAL_MS = 10_000;
class PolymarketWSManager {
    // outcome token ID → subscriptions
    subs = new Map();
    // slug → outcome token IDs, in outcomeIndex order
    slugToTokens = new Map();
    // slug → alert titles, in outcomeIndex order
    slugToTitles = new Map();
    // outcome token ID → last mid price seen on the current connection
    lastPrice = new Map();
    // outcome token ID → tail of its update queue, so claims run in feed order
    queues = new Map();
    ws = null;
    supabase;
    reconnectTimer = null;
    pingTimer = null;
    // Subscriptions whose slug has not been resolved to token IDs yet
    pendingSlugs = new Map();
    resolvingSlugs = new Set();
    // Before connect(), slugs are only queued; afterwards they resolve immediately
    started = false;
    constructor(supabase) {
        this.supabase = supabase;
    }
    watch(slug, workflowId, nodeId, outcomeIndex = 0) {
        const sub = { workflowId, nodeId, slug, outcomeIndex: parseOutcomeIndex(outcomeIndex) };
        // A node watches one outcome — drop whatever it watched before an edit
        this.removeSubs(s => s.workflowId === workflowId && s.nodeId === nodeId &&
            (s.slug !== slug || s.outcomeIndex !== sub.outcomeIndex));
        if (this.slugToTokens.has(slug)) {
            this.addSub(sub);
            return;
        }
        const pending = this.pendingSlugs.get(slug) ?? [];
        if (!pending.some(s => s.workflowId === workflowId && s.nodeId === nodeId)) {
            this.pendingSlugs.set(slug, [...pending, sub]);
        }
        // Also retries slugs that failed earlier, since index.ts re-registers every 60s
        if (this.started)
            void this.resolveSlugs([slug]);
    }
    unregisterWorkflow(workflowId) {
        this.removeSubs(s => s.workflowId === workflowId);
    }
    async connect() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this.started = true;
        await this.resolveSlugs([...this.pendingSlugs.keys()]);
        this.ws = new ws_1.default(WS_URL);
        this.ws.on('open', () => {
            console.log('[polymarket-ws] connected');
            this.lastPrice.clear();
            // Sent even when empty: the server closes connections that never subscribe
            this.send({ type: 'market', assets_ids: [...this.subs.keys()] });
            this.stopPing();
            this.pingTimer = setInterval(() => {
                if (this.ws?.readyState === ws_1.default.OPEN)
                    this.ws.send('PING');
            }, PING_INTERVAL_MS);
        });
        this.ws.on('message', (raw) => {
            const text = raw.toString();
            if (text === 'PONG')
                return;
            // Errors arrive as plain text, e.g. "INVALID OPERATION"
            if (!text.startsWith('{') && !text.startsWith('[')) {
                console.warn('[polymarket-ws] server message:', text);
                return;
            }
            try {
                const msgs = JSON.parse(text);
                const arr = Array.isArray(msgs) ? msgs : [msgs];
                for (const msg of arr)
                    this.handleMessage(msg);
            }
            catch (e) {
                console.error('[polymarket-ws] parse error:', e);
            }
        });
        this.ws.on('close', () => {
            console.log('[polymarket-ws] disconnected — reconnecting in 5s');
            this.stopPing();
            this.reconnectTimer = setTimeout(() => this.connect(), 5000);
        });
        this.ws.on('error', (err) => console.error('[polymarket-ws] error:', err.message));
    }
    stopPing() {
        if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
        }
    }
    async resolveSlugs(slugs) {
        await Promise.all(slugs.map(async (slug) => {
            if (this.resolvingSlugs.has(slug))
                return;
            this.resolvingSlugs.add(slug);
            try {
                const res = await (0, retry_1.fetchWithRetry)(`https://gamma-api.polymarket.com/markets?slug=${encodeURIComponent(slug)}&limit=1`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
                if (!res.ok)
                    throw new Error(`Gamma API ${res.status}`);
                const data = await res.json();
                // Gamma returns this array JSON-encoded as a string
                const tokenIds = JSON.parse(data[0]?.clobTokenIds ?? '[]');
                if (tokenIds.length === 0) {
                    console.error('[polymarket-ws] no clobTokenIds for slug:', slug);
                    return;
                }
                this.slugToTokens.set(slug, tokenIds);
                const { question, outcomes } = data[0];
                if (question) {
                    const labels = JSON.parse(outcomes ?? '[]');
                    this.slugToTitles.set(slug, tokenIds.map((_, i) => (0, market_title_1.marketTitle)(question, labels[i])));
                }
                // Read after the await: workflows may have been removed or added meanwhile
                const pending = this.pendingSlugs.get(slug) ?? [];
                this.pendingSlugs.delete(slug);
                for (const sub of pending)
                    this.addSub(sub);
            }
            catch (e) {
                console.error('[polymarket-ws] slug resolve failed:', slug, e);
            }
            finally {
                this.resolvingSlugs.delete(slug);
            }
        }));
    }
    addSub(sub) {
        const tokenId = this.slugToTokens.get(sub.slug)?.[sub.outcomeIndex];
        if (!tokenId) {
            console.error('[polymarket-ws] no such outcome:', sub.slug, sub.outcomeIndex);
            return;
        }
        const existing = this.subs.get(tokenId);
        if (existing?.some(s => s.workflowId === sub.workflowId && s.nodeId === sub.nodeId))
            return;
        this.subs.set(tokenId, [...(existing ?? []), sub]);
        if (!existing) {
            // The server replies with a book snapshot, which gives the first price
            this.send({ operation: 'subscribe', assets_ids: [tokenId] });
        }
        else {
            // No new snapshot for a token already streaming — use the price we have
            const price = this.lastPrice.get(tokenId);
            if (price !== undefined)
                this.enqueue(tokenId, () => this.processUpdate(sub, price));
        }
    }
    removeSubs(matches) {
        for (const [tokenId, entries] of this.subs.entries()) {
            const kept = entries.filter(s => !matches(s));
            if (kept.length > 0) {
                this.subs.set(tokenId, kept);
                continue;
            }
            this.subs.delete(tokenId);
            this.lastPrice.delete(tokenId);
            this.send({ operation: 'unsubscribe', assets_ids: [tokenId] });
        }
        for (const [slug, entries] of this.pendingSlugs.entries()) {
            const kept = entries.filter(s => !matches(s));
            if (kept.length === 0)
                this.pendingSlugs.delete(slug);
            else
                this.pendingSlugs.set(slug, kept);
        }
    }
    send(payload) {
        if (this.ws?.readyState !== ws_1.default.OPEN)
            return;
        this.ws.send(JSON.stringify(payload));
    }
    handleMessage(msg) {
        if (msg.event_type === 'book') {
            // Levels are sorted worst → best, but take the extremes rather than rely on it
            this.updatePrice(msg.asset_id, bestPrice(msg.bids, Math.max), bestPrice(msg.asks, Math.min));
        }
        else if (msg.event_type === 'price_change') {
            // One message covers several tokens, including outcomes we did not subscribe
            // to. `price` is the order book level that changed, not the market price.
            for (const change of msg.price_changes ?? []) {
                if (change.best_bid === undefined || change.best_ask === undefined)
                    continue;
                this.updatePrice(change.asset_id, parseFloat(change.best_bid), parseFloat(change.best_ask));
            }
        }
    }
    updatePrice(tokenId, bestBid, bestAsk) {
        if (!this.subs.has(tokenId))
            return;
        const price = midPrice(bestBid, bestAsk);
        // Most messages do not move the best bid/ask; skip those to spare the database
        if (price === null || price === this.lastPrice.get(tokenId))
            return;
        this.lastPrice.set(tokenId, price);
        this.enqueue(tokenId, async () => {
            for (const sub of this.subs.get(tokenId) ?? [])
                await this.processUpdate(sub, price);
        });
    }
    enqueue(tokenId, task) {
        const tail = (this.queues.get(tokenId) ?? Promise.resolve())
            .then(task)
            .catch(e => console.error('[polymarket-ws] update failed:', e))
            .finally(() => { if (this.queues.get(tokenId) === tail)
            this.queues.delete(tokenId); });
        this.queues.set(tokenId, tail);
    }
    async processUpdate({ workflowId, nodeId, slug, outcomeIndex }, price) {
        const { data: wf } = await this.supabase
            .from('workflows')
            .select('*')
            .eq('id', workflowId)
            .single();
        if (!wf || !wf.enabled)
            return;
        const node = wf.nodes.find((n) => n.id === nodeId);
        if (!node)
            return;
        // The node was edited and we have not been told yet: this price is not its price
        if (node.config?.marketSlug !== slug || parseOutcomeIndex(node.config?.outcomeIndex) !== outcomeIndex)
            return;
        if (!(0, delivery_1.canDeliver)(wf, nodeId))
            return;
        const threshold = parseFloat(node.config?.priceThreshold ?? '0.5');
        const direction = node.config?.direction ?? 'any';
        const inZone = direction === 'any' ||
            (direction === 'above' && price >= threshold) ||
            (direction === 'below' && price <= threshold);
        const { data: claimed, error } = await this.supabase.rpc('claim_market_threshold', {
            p_workflow_id: workflowId,
            p_node_id: nodeId,
            p_platform: 'polymarket',
            p_market_key: slug,
            p_price: price,
            p_in_zone: inZone,
        });
        if (error) {
            console.error('[polymarket-ws] threshold claim failed:', error.message);
            return;
        }
        if (claimed === true) {
            console.log(`[polymarket-ws] threshold crossed — ${slug} @ ${(price * 100).toFixed(0)}¢`);
            await (0, notifier_1.notify)(wf, node, price, this.supabase, this.slugToTitles.get(slug)?.[outcomeIndex]);
        }
    }
}
exports.PolymarketWSManager = PolymarketWSManager;
function parseOutcomeIndex(value) {
    return parseInt(String(value ?? '0'), 10);
}
function bestPrice(levels, pick) {
    return levels?.length ? pick(...levels.map(l => parseFloat(l.price))) : NaN;
}
// Same formula as Gamma's outcomePrices, which the cron path uses: an empty bid
// side counts as 0 and an empty ask side as 1. Returns null for an empty book.
function midPrice(bestBid, bestAsk) {
    const bid = Number.isFinite(bestBid) ? bestBid : 0;
    const ask = Number.isFinite(bestAsk) && bestAsk > 0 ? bestAsk : 1;
    if (bid <= 0 && ask >= 1)
        return null;
    return Number(((bid + ask) / 2).toFixed(6)); // drop float noise before comparing to thresholds
}
