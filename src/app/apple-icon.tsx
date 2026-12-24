import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#07131c' }}>
        <svg width="130" height="130" viewBox="0 0 48 48"><path d="M26.5 7 9 27.5h13.2L20.8 41 39 20.5H25.6L26.5 7z" fill="#22d3ee" /></svg>
      </div>
    ),
    size,
  );
}
