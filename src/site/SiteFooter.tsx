import Link from 'next/link';
import { BrandMark } from './SiteHeader';

const GROUPS = [
  { title: 'Markets', links: [['/markets', 'Live markets'], ['/kalshi-alerts', 'Kalshi alerts'], ['/polymarket-alerts', 'Polymarket alerts'], ['/prediction-market-alerts', 'Prediction market alerts']] },
  { title: 'Alert channels', links: [['/telegram-prediction-market-alerts', 'Telegram alerts'], ['/discord-prediction-market-alerts', 'Discord alerts'], ['/prediction-market-webhook-alerts', 'Webhook alerts']] },
  { title: 'MarketPing', links: [['/pricing', 'Pricing'], ['/privacy', 'Privacy'], ['/terms', 'Terms']] },
] as const;

export function SiteFooter() {
  return (
    <footer className="section-border px-6 py-12">
      <div className="mx-auto grid max-w-[1200px] gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white"><BrandMark />MarketPing</div>
          <p className="mt-3 max-w-xs text-xs leading-5 text-white/60">
            Price alerts for prediction markets. Not affiliated with Kalshi or Polymarket. Not financial advice.
          </p>
          <a href="mailto:bennycortese@gmail.com" className="mt-3 inline-block text-xs text-white/70 hover:text-white">Contact support</a>
        </div>
        {GROUPS.map(group => (
          <nav key={group.title} aria-label={group.title}>
            <p className="text-xs font-semibold text-white">{group.title}</p>
            <ul className="mt-3 space-y-2">
              {group.links.map(([href, label]) => (
                <li key={href}><Link href={href} className="text-xs text-white/65 hover:text-white">{label}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
