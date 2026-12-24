import Link from 'next/link';
import { LandingNavAccount } from '../LandingAuthActions';

export function BrandMark({ size = 14 }: { size?: number }) {
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-md border border-cyan-500/20 bg-cyan-500/10">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="#06b6d4" />
      </svg>
    </span>
  );
}

const linkClass = 'px-2 py-1.5 text-sm text-white/70 transition-colors hover:text-white sm:px-3';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-background/95 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex items-center gap-1 sm:gap-3">
          <Link href="/" className="mr-1 flex items-center gap-2">
            <BrandMark />
            <span className="hidden text-sm font-semibold tracking-tight text-white sm:inline">MarketPing</span>
          </Link>
          <Link href="/markets" className={linkClass}>Markets</Link>
          <Link href="/pricing" className={linkClass}>Pricing</Link>
        </div>
        <LandingNavAccount />
      </nav>
    </header>
  );
}
