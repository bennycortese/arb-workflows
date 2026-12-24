'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { formatCents, type PricePoint, type Range } from '../lib/markets/types';

const H = 260, TOP = 14, BOTTOM = 26, RIGHT = 44;

function timeLabel(t: number, range: Range, precise = false): string {
  const d = new Date(t * 1000);
  if (range === '1D') return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (precise && range !== 'ALL') return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(range === 'ALL' ? { year: 'numeric' } : {}) });
}

/** One outcome's price over time, with the alert target drawn on top. */
export function PriceChart({ points, range, target, label, onScrub }: {
  points: PricePoint[];
  range: Range;
  target: number | null;
  label: string;
  onScrub: (point: PricePoint | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<number | null>(null);
  // Dates depend on the visitor's time zone, so they only render in the browser
  const [mounted, setMounted] = useState(false);
  const gradient = useId();

  useEffect(() => {
    setMounted(true);
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { setHover(null); onScrub(null); }, [points, onScrub]);

  if (points.length < 2) {
    return (
      <div ref={ref} className="flex h-[260px] items-center justify-center rounded-xl border border-dashed border-white/[0.1] text-sm text-white/55">
        No price history for this range yet
      </div>
    );
  }

  const values = points.map(d => d.p).concat(target ?? []);
  let lo = Math.min(...values), hi = Math.max(...values);
  const pad = Math.max((hi - lo) * 0.12, 0.02);
  lo = Math.max(0, lo - pad); hi = Math.min(1, hi + pad);

  const x0 = points[0].t, x1 = points[points.length - 1].t;
  const plotW = width - RIGHT;
  const x = (t: number) => ((t - x0) / (x1 - x0 || 1)) * plotW;
  const y = (p: number) => TOP + (1 - (p - lo) / (hi - lo)) * (H - TOP - BOTTOM);

  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25].find(s => (hi - lo) / s <= 5) ?? 0.25;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(v);

  const line = points.map((d, i) => `${i ? 'L' : 'M'}${x(d.t).toFixed(1)} ${y(d.p).toFixed(1)}`).join('');
  const last = points[points.length - 1];
  const active = hover === null ? null : points[hover];

  function select(index: number | null) {
    setHover(index);
    onScrub(index === null ? null : points[index]);
  }
  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const t = x0 + ((e.clientX - box.left) / plotW) * (x1 - x0);
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    select(best);
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') return select(null);
    const move = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!move) return;
    e.preventDefault();
    select(Math.min(points.length - 1, Math.max(0, (hover ?? points.length - 1) + move)));
  }

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width="100%" height={H} viewBox={`0 0 ${width} ${H}`} role="img" tabIndex={0}
        aria-label={`${label} price: from ${formatCents(points[0].p)} to ${formatCents(last.p)}. Use the arrow keys to read each point.`}
        className="block touch-pan-y select-none rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => select(null)} onKeyDown={onKeyDown} onBlur={() => select(null)}
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.16" /><stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map(v => (
          <g key={v}>
            <line x1={0} x2={plotW} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.06)" />
            {/* The target label sits on the same edge, so drop ticks it would cover */}
            {(target === null || Math.abs(y(v) - y(target)) > 12) && (
              <text x={width} y={y(v) + 4} textAnchor="end" fontSize="11" fill="rgba(255,255,255,0.5)" className="tabular-nums">{formatCents(v)}</text>
            )}
          </g>
        ))}
        <path d={`${line}L${x(x1).toFixed(1)} ${H - BOTTOM}L0 ${H - BOTTOM}Z`} fill={`url(#${gradient})`} />
        <path d={line} fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {target !== null && (
          <g>
            <line x1={0} x2={plotW} y1={y(target)} y2={y(target)} stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="5 4" />
            <text x={width} y={y(target) + 4} textAnchor="end" fontSize="11" fontWeight="700" fill="#fbbf24" className="tabular-nums">{formatCents(target)}</text>
          </g>
        )}
        {active ? (
          <line x1={x(active.t)} x2={x(active.t)} y1={TOP} y2={H - BOTTOM} stroke="rgba(255,255,255,0.35)" />
        ) : null}
        <circle cx={x((active ?? last).t)} cy={y((active ?? last).p)} r="4.5" fill="#22d3ee" stroke="hsl(222 26% 5%)" strokeWidth="2" />
        {mounted && !active && (
          <>
            <text x={0} y={H - 6} fontSize="11" fill="rgba(255,255,255,0.5)">{timeLabel(x0, range)}</text>
            <text x={plotW} y={H - 6} textAnchor="end" fontSize="11" fill="rgba(255,255,255,0.5)">{timeLabel(x1, range)}</text>
          </>
        )}
        {mounted && active && (
          <text x={Math.min(Math.max(x(active.t), 60), plotW - 60)} y={H - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="white">
            {timeLabel(active.t, range, true)}
          </text>
        )}
      </svg>
    </div>
  );
}
