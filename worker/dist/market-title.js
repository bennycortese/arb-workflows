"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.marketTitle = marketTitle;
exports.fetchKalshiTitle = fetchKalshiTitle;
/** What to call a market in an alert. "Yes" is implied; any other outcome is named. */
function marketTitle(question, outcome) {
    return outcome && outcome !== 'Yes' ? `${question} (${outcome})` : question;
}
/** Kalshi's title for a ticker, or undefined. Never throws: an alert must not wait on or fail over its title. */
async function fetchKalshiTitle(ticker) {
    try {
        const res = await fetch(`https://api.elections.kalshi.com/trade-api/v2/markets/${encodeURIComponent(ticker.toUpperCase())}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(3000) });
        if (!res.ok)
            return undefined;
        const data = await res.json();
        return data.market?.title || undefined;
    }
    catch {
        return undefined;
    }
}
