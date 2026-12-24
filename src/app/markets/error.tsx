'use client';

export default function MarketError({ reset }: { reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center">
      <h1 className="text-xl font-bold text-white">Live prices didn’t load</h1>
      <p className="max-w-sm text-sm text-white/65">Kalshi or Polymarket isn’t responding right now. Alerts you already set keep running.</p>
      <button type="button" onClick={reset} className="mt-2 h-11 rounded-lg bg-cyan-500 px-6 text-sm font-semibold text-black hover:bg-cyan-400">Try again</button>
    </main>
  );
}
