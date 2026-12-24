export function normalizeMarketIdentifier(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';

  const withoutQuery = trimmed.split(/[?#]/, 1)[0].replace(/\/+$/, '');
  const segments = withoutQuery.split('/').filter(Boolean);
  const identifier = segments.at(-1) ?? withoutQuery;

  try {
    return decodeURIComponent(identifier);
  } catch {
    return identifier;
  }
}

/** Turns what someone typed or pasted into a search query for both platforms */
export function marketSearchQuery(value: string): string {
  const raw = value.trim();
  if (!/^https?:\/\//i.test(raw)) return raw;
  const kalshi = raw.match(/^https?:\/\/(?:[\w-]+\.)*kalshi\.com\/(?:markets|events)\/([^?#]+)/i);
  if (kalshi) {
    // /markets/{series}/{slug}/{event}: tickers only match with their hyphens kept
    const [series, , event] = kalshi[1].split('/').filter(Boolean);
    return event ?? series ?? '';
  }
  return normalizeMarketIdentifier(raw).replace(/-/g, ' ');
}
