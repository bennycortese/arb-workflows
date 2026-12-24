import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pricing: Free & Pro Plans',
  description: 'MarketPing is free for one active alert workflow. Pro is $19 a month or $149 a year for unlimited Kalshi and Polymarket alerts and every delivery channel.',
  alternates: { canonical: '/pricing' },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
