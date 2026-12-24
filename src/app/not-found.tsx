import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '../site/SiteHeader';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="flex flex-col items-center px-6 py-32 text-center">
        <h1 className="text-2xl font-bold text-white">This page isn’t here</h1>
        <p className="mt-3 max-w-sm text-sm leading-6 text-white/65">If you were looking for a market, it may have closed. The open ones are all on the markets page.</p>
        <Link href="/markets" className="mt-6 inline-flex h-11 items-center rounded-lg bg-cyan-500 px-6 text-sm font-semibold text-black hover:bg-cyan-400">See live markets</Link>
      </main>
    </div>
  );
}
