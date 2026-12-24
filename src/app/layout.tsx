import type { Metadata } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.marketping.ai'),
  title: {
    default: 'Kalshi & Polymarket Price Alerts | MarketPing',
    template: '%s | MarketPing',
  },
  description: 'Get a message when a Kalshi or Polymarket market hits your price. Free alerts by email or Telegram, plus Discord, Slack, SMS and webhooks on Pro.',
  applicationName: 'MarketPing',
  authors: [{ name: 'Benjamin Cortese' }],
  creator: 'MarketPing',
  publisher: 'MarketPing',
  openGraph: {
    type: 'website',
    siteName: 'MarketPing',
    title: 'Kalshi & Polymarket Price Alerts | MarketPing',
    description: 'Monitor prediction market prices and send automated alerts to Discord, Telegram, Slack, email, SMS, or any webhook.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Kalshi & Polymarket Price Alerts | MarketPing',
    description: 'No-code prediction market monitoring and automated price alerts.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider>{children}</ClerkProvider>
      </body>
    </html>
  );
}
