import type { Workflow, WorkflowNode } from '../atoms';
import { formatCents, type Outcome, type Platform } from '../lib/markets/types';

export type Delivery =
  | { type: 'email'; toEmail: string }
  | { type: 'telegram'; chatId: string; chatLabel: string; chatSignature: string };

export type AlertDirection = 'above' | 'below';

/** Picking a target implies the direction. Null when the target is the current price. */
export function directionFor(price: number, targetCents: number): AlertDirection | null {
  const diff = targetCents - price * 100;
  if (Math.abs(diff) < 0.05) return null;
  return diff > 0 ? 'above' : 'below';
}

/** A nearby target that has not been reached yet */
export function defaultTarget(price: number): number {
  const cents = price * 100;
  return cents <= 90 ? Math.max(1, Math.ceil(cents + 0.5) + 4) : Math.max(1, Math.floor(cents) - 5);
}

export const clampTarget = (cents: number) => Math.min(99, Math.max(1, Math.round(cents)));

export function alertName(outcome: Outcome, title: string, targetCents: number, direction: AlertDirection): string {
  // Target first: names get cut short on cards, and this is the part that differs
  const subject = outcome.label === 'Yes' ? title : `${outcome.label}, ${title}`;
  const name = `${direction === 'above' ? 'Reaches' : 'Drops to'} ${formatCents(targetCents / 100)}: ${subject}`;
  return name.length > 90 ? `${name.slice(0, 89).trimEnd()}…` : name;
}

/** Turns the alert ticket into the same workflow the visual builder makes */
export function buildAlertWorkflow(input: {
  platform: Platform;
  title: string;
  outcome: Outcome;
  targetCents: number;
  direction: AlertDirection;
  delivery: Delivery;
  enabled: boolean;
  createNode: (type: 'kalshi' | 'polymarket' | 'email' | 'telegram') => WorkflowNode;
  id: string;
}): Workflow {
  const { platform, outcome, delivery, createNode } = input;
  const source = createNode(platform);
  const action = createNode(delivery.type);
  const threshold = { priceThreshold: (input.targetCents / 100).toFixed(2), direction: input.direction };
  const { type: _type, ...deliveryConfig } = delivery;

  source.config = {
    ...source.config,
    ...threshold,
    ...(platform === 'kalshi'
      ? { marketTicker: outcome.marketId }
      : { marketSlug: outcome.marketId, outcomeIndex: String(outcome.outcomeIndex) }),
  } as WorkflowNode['config'];
  action.config = { ...action.config, ...deliveryConfig } as WorkflowNode['config'];

  return {
    id: input.id,
    name: alertName(outcome, input.title, input.targetCents, input.direction),
    enabled: input.enabled,
    createdAt: new Date().toISOString(),
    nodes: [{ ...source, position: { x: 80, y: 80 } }, { ...action, position: { x: 560, y: 80 } }],
    edges: [{ id: `e-${source.id}-${action.id}`, source: source.id, target: action.id }],
  };
}
