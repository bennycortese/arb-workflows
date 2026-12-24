import type { Metadata } from 'next';
import IntentLandingPage from '../../IntentLandingPage';

const description = 'Send a JSON webhook when a Kalshi or Polymarket price reaches your target. Connect it to Zapier, Make, n8n or your own server without polling either API.';

export const metadata: Metadata = {
  title: 'Kalshi & Polymarket Webhooks',
  description,
  alternates: { canonical: '/prediction-market-webhook-alerts' },
  openGraph: { title: 'Kalshi & Polymarket Webhooks | MarketPing', description, url: '/prediction-market-webhook-alerts' },
};

export const revalidate = 600;

const sections = [
  {
    title: 'Price moves as events, not polling',
    paragraphs: [
      'Reacting to a prediction market in your own tools normally means polling an API, remembering the last price, and handling retries. MarketPing does that and sends your endpoint one HTTPS request when a market reaches the price you set.',
      'The same request format covers Kalshi and Polymarket, so whatever receives it does not need to know the difference between a ticker and a slug.',
    ],
    bullets: ['One JSON format for both platforms', 'Automatic retries when a request fails', 'An optional secret header', 'No repeat events while a price stays put'],
  },
  {
    title: 'What the request contains',
    paragraphs: [
      'Each event is a POST with a JSON body. The event field is market.threshold_crossed. The rest describes the market and your rule: market, platform, price, threshold, direction, url, and message, which is text you write yourself.',
      'If you set a secret, it arrives in the X-MarketPing-Secret header. Check it before you trust the request. Endpoints must use HTTPS and be reachable from the public internet.',
    ],
  },
  {
    title: 'Connect it to Zapier, Make or n8n',
    paragraphs: [
      'Start a workflow in your automation tool with its webhook trigger and copy the URL it gives you. Paste that into a Webhook step in MarketPing and send a test, so the tool can learn the fields. From there you can add a spreadsheet row, open a ticket, or start any other step the tool supports.',
    ],
    bullets: ['Log price moves to a spreadsheet', 'Start an internal review', 'Update a dashboard', 'Send to a chat tool we don’t support yet'],
  },
];

const faqs = [
  { question: 'Does MarketPing place trades from a webhook?', answer: 'No. MarketPing reads public prices and sends notifications. It never places orders or holds funds.' },
  { question: 'How do I know a request came from MarketPing?', answer: 'Set a secret on the Webhook step. MarketPing sends it in the X-MarketPing-Secret header with every request, and your endpoint can reject anything without it.' },
  { question: 'Which plan includes webhooks?', answer: 'Webhooks are part of MarketPing Pro, at $19 a month or $149 a year.' },
  { question: 'What happens if my endpoint is down?', answer: 'MarketPing retries a failed request a few times. If it still fails, the error appears in your run history on the dashboard.' },
];

export default function WebhookAlertsPage() {
  return (
    <IntentLandingPage
      eyebrow="Webhook delivery"
      title="Kalshi and Polymarket webhooks"
      accent="for your own tools."
      description={description}
      canonicalPath="/prediction-market-webhook-alerts"
      sections={sections}
      faqs={faqs}
      relatedGuides={[
        { href: '/discord-prediction-market-alerts', label: 'Discord market alerts', description: 'Post price moves to a channel without running a bot.' },
        { href: '/prediction-market-alerts', label: 'Prediction market alerts', description: 'How alerts work across Kalshi and Polymarket.' },
      ]}
    />
  );
}
