interface DeliveryNode { id: string; type: string }
interface DeliveryWorkflow<N extends DeliveryNode> {
  nodes: N[];
  edges?: { source: string; target: string }[];
}

const ACTION_TYPES = new Set(['discord', 'email', 'sms', 'webhook', 'telegram', 'slack']);

/** Actions fed by a source node. Workflows without edges send to every action. */
export function connectedActions<N extends DeliveryNode>(workflow: DeliveryWorkflow<N>, sourceNodeId: string): N[] {
  const actions = workflow.nodes.filter(node => ACTION_TYPES.has(node.type));
  const edges = workflow.edges ?? [];
  if (edges.length === 0) return actions;

  const connectedIds = new Set(edges.filter(e => e.source === sourceNodeId).map(e => e.target));
  return actions.filter(action => connectedIds.has(action.id));
}

function missingKey(type: string, env: NodeJS.ProcessEnv): string | null {
  if (type === 'email' && !env.AGENT_MAIL_API_KEY) return 'AGENT_MAIL_API_KEY';
  if (type === 'telegram' && !env.TELEGRAM_BOT_TOKEN) return 'TELEGRAM_BOT_TOKEN';
  if (type === 'sms') {
    if (!env.TWILIO_ACCOUNT_SID) return 'TWILIO_ACCOUNT_SID';
    if (!env.TWILIO_API_KEY_SECRET && !env.TWILIO_AUTH_TOKEN) return 'TWILIO_AUTH_TOKEN';
    if (!env.TWILIO_PHONE_NUMBER && !env.TWILIO_FROM_NUMBER) return 'TWILIO_PHONE_NUMBER';
  }
  return null;
}

/** Channels this worker can't send on, with the first setting each one lacks. */
export function missingDeliveryKeys(env: NodeJS.ProcessEnv = process.env): { type: string; key: string }[] {
  return [...ACTION_TYPES].flatMap(type => {
    const key = missingKey(type, env);
    return key ? [{ type, key }] : [];
  });
}

const warned = new Set<string>();

/**
 * Claiming a threshold marks its alert as sent, so nothing retries it. Call this
 * before claiming: when a key is missing here, the alert is left unclaimed and the
 * app's 5-minute check, which has its own keys, delivers it instead.
 */
export function canDeliver(
  workflow: DeliveryWorkflow<DeliveryNode>,
  sourceNodeId: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  for (const action of connectedActions(workflow, sourceNodeId)) {
    const key = missingKey(action.type, env);
    if (!key) continue;
    if (!warned.has(key)) {
      warned.add(key);
      console.error(`[worker] ${key} not set — leaving ${action.type} alerts to the 5-minute check`);
    }
    return false;
  }
  return true;
}
