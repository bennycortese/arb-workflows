import type { Metadata } from 'next';
import IntentLandingPage from '../../IntentLandingPage';

const description = 'Post Kalshi and Polymarket price alerts to a Discord channel. Set it up with a channel webhook, write your own message, and skip building a bot.';

export const metadata: Metadata = {
  title: 'Discord Alerts for Kalshi & Polymarket',
  description,
  alternates: { canonical: '/discord-prediction-market-alerts' },
  openGraph: { title: 'Discord Alerts for Kalshi & Polymarket | MarketPing', description, url: '/discord-prediction-market-alerts' },
};

export const revalidate = 600;

const sections = [
  {
    title: 'Prediction market alerts for your whole server',
    paragraphs: [
      'When a group follows the same markets, someone usually ends up pasting prices into chat. MarketPing does that part. It watches the Kalshi and Polymarket prices you choose and posts to your Discord channel when one reaches your target.',
      'There is no bot to invite or host. Discord channels accept messages through a webhook, which is a private link you create in the channel settings and paste into MarketPing.',
    ],
    bullets: ['Post to any channel you manage', 'Write the message yourself', 'Watch several markets from one workflow', 'One post per price move, not a flood'],
  },
  {
    title: 'How to set up a Discord alert',
    paragraphs: [
      'In Discord, open the channel’s settings, go to Integrations, then Webhooks, and create one. Copy its URL. In MarketPing, create a workflow, choose the Kalshi or Polymarket market and the price you care about, then add a Discord step and paste the URL.',
      'Use the test button to post a sample message before you turn the workflow on. Treat the webhook URL like a password, because anyone who has it can post in that channel. If it leaks, delete it in Discord and create a new one.',
    ],
  },
  {
    title: 'What the message can include',
    paragraphs: [
      'You control the wording with placeholders that MarketPing fills in when the alert fires. For example, “{{market}} is now {{price}} on {{platform}}” becomes a sentence with the live values.',
    ],
    bullets: ['{{market}}, the market being watched', '{{price}}, the price that set it off', '{{threshold}} and {{direction}}, your rule', '{{url}}, a link back to the market'],
  },
];

const faqs = [
  { question: 'Do I need to add a bot to my Discord server?', answer: 'No. MarketPing posts through a channel webhook, so there is no bot to invite. You need permission to manage webhooks in that channel.' },
  { question: 'Are Discord alerts free?', answer: 'Discord delivery is part of MarketPing Pro. The Free plan includes email and Telegram alerts.' },
  { question: 'Can one alert go to Discord and somewhere else?', answer: 'Yes. On Pro, one market can feed several channels, so the same price move can post to Discord and also reach you by email or Telegram.' },
  { question: 'How often are prices checked?', answer: 'At least once every five minutes for every active workflow.' },
];

export default function DiscordAlertsPage() {
  return (
    <IntentLandingPage
      eyebrow="Discord delivery"
      title="Kalshi and Polymarket alerts"
      accent="in your Discord."
      description={description}
      canonicalPath="/discord-prediction-market-alerts"
      sections={sections}
      faqs={faqs}
      relatedGuides={[
        { href: '/telegram-prediction-market-alerts', label: 'Telegram market alerts', description: 'Send alerts to a private chat or group. Included in the Free plan.' },
        { href: '/prediction-market-webhook-alerts', label: 'Webhook alerts', description: 'Send price moves to Zapier, Make, n8n or your own code.' },
      ]}
    />
  );
}
