'use client';

import { useEffect, useRef, useState } from 'react';

export function Thumb({ src, title, size = 40 }: { src: string | null; title: string; size?: number }) {
  const [failed, setFailed] = useState(!src);
  const ref = useRef<HTMLImageElement>(null);
  // An image can fail before React attaches onError to server-rendered markup
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  const style = { width: size, height: size };
  if (failed || !src) {
    return (
      <span aria-hidden="true" style={style} className="flex flex-shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-sm font-semibold text-white/50">
        {title.trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} src={src} alt="" width={size} height={size} loading="lazy" decoding="async" style={style}
      className="flex-shrink-0 rounded-lg bg-white/[0.06] object-cover" onError={() => setFailed(true)} />
  );
}
