import { ImageResponse } from 'next/og';
import { getEvent } from '../../../../lib/markets/server';
import { formatChance } from '../../../../lib/markets/types';

export const alt = 'Live prediction market odds on MarketPing';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const revalidate = 300;

export default async function Image({ params }: { params: Promise<{ platform: string; id: string }> }) {
  const { platform, id } = await params;
  const event = platform === 'kalshi' || platform === 'polymarket'
    ? await getEvent(platform, decodeURIComponent(id)).catch(() => null) : null;
  const title = event?.title ?? 'Live Kalshi and Polymarket odds';
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', padding: 72, background: '#070b14', color: 'white', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', fontSize: 28, color: '#22d3ee', fontWeight: 700 }}>
          {event ? (event.platform === 'kalshi' ? 'Kalshi' : 'Polymarket') : 'MarketPing'}
        </div>
        <div style={{ display: 'flex', marginTop: 20, fontSize: title.length > 60 ? 50 : 62, lineHeight: 1.12, fontWeight: 800 }}>{title.slice(0, 120)}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 'auto' }}>
          {(event?.outcomes ?? []).slice(0, 3).map(o => (
            <div key={o.key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 36, borderTop: '2px solid rgba(255,255,255,0.12)', paddingTop: 14 }}>
              <span style={{ color: '#cbd5e1' }}>{o.label.slice(0, 44)}</span>
              <span style={{ fontWeight: 800 }}>{formatChance(o.price)}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', marginTop: 32, fontSize: 26, color: '#94a3b8' }}>marketping.ai</div>
      </div>
    ),
    size,
  );
}
