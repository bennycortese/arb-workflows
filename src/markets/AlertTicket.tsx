'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useClerk, useUser } from '@clerk/nextjs';
import { useSetAtom } from 'jotai';
import { v4 as uuidv4 } from 'uuid';
import { createNode, workflowsLoadedAtom } from '../atoms';
import { Button } from '../@/components/ui/button';
import { formatCents, type Outcome, type Platform } from '../lib/markets/types';
import { buildAlertWorkflow, clampTarget, directionFor, type Delivery } from './alertDraft';

interface TelegramChat { chatId: string; label: string; signature: string }
type Status =
  | { state: 'idle' | 'saving' }
  | { state: 'limit' | 'error'; message: string }
  | { state: 'done'; id: string; enabled: boolean };

const stepClass = 'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border border-white/[0.12] text-xl text-white hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400';

export function AlertTicket({ platform, title, outcome, target, onTarget, draftKey }: {
  platform: Platform;
  title: string;
  outcome: Outcome;
  target: number;
  onTarget: (cents: number) => void;
  draftKey: string;
}) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { openSignUp } = useClerk();
  const refreshDashboard = useSetAtom(workflowsLoadedAtom);
  const [channel, setChannel] = useState<Delivery['type']>('email');
  const [email, setEmail] = useState('');
  const [chats, setChats] = useState<TelegramChat[] | null>(null);
  const [chatId, setChatId] = useState('');
  const [status, setStatus] = useState<Status>({ state: 'idle' });

  const accountEmail = user?.primaryEmailAddress?.emailAddress;
  useEffect(() => { if (accountEmail) setEmail(current => current || accountEmail); }, [accountEmail]);
  useEffect(() => { setStatus({ state: 'idle' }); }, [outcome.key, target]);

  useEffect(() => {
    if (channel !== 'telegram' || !isSignedIn || chats) return;
    fetch('/api/telegram/connections')
      .then(r => (r.ok ? r.json() : { connections: [] }))
      .then(d => { setChats(d.connections ?? []); setChatId(d.connections?.[0]?.chatId ?? ''); })
      .catch(() => setChats([]));
  }, [channel, isSignedIn, chats]);

  const direction = directionFor(outcome.price, target);
  const chat = chats?.find(c => c.chatId === chatId);
  const delivery: Delivery | null = channel === 'email'
    ? (/^\S+@\S+\.\S+$/.test(email.trim()) ? { type: 'email', toEmail: email.trim() } : null)
    : (chat ? { type: 'telegram', chatId: chat.chatId, chatLabel: chat.label, chatSignature: chat.signature } : null);

  function signUp() {
    // Google sign-up leaves the page, so keep the ticket for when they come back
    sessionStorage.setItem('marketping_alert_draft', JSON.stringify({ draftKey, outcome: outcome.key, target }));
    const back = window.location.href;
    openSignUp({ forceRedirectUrl: back, signInForceRedirectUrl: back });
  }

  async function save(enabled: boolean) {
    if (!direction || !delivery) return;
    setStatus({ state: 'saving' });
    const id = uuidv4();
    try {
      const workflow = buildAlertWorkflow({
        platform, title, outcome, targetCents: target, direction, delivery, enabled, createNode, id,
      });
      const res = await fetch('/api/workflows/save', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(workflow),
      });
      if (res.ok) {
        refreshDashboard(false);
        setStatus({ state: 'done', id, enabled });
        return;
      }
      const data = await res.json().catch(() => ({}));
      setStatus({
        state: data.code === 'free_plan_limit' ? 'limit' : 'error',
        message: data.error ?? 'Your alert was not saved. Try again.',
      });
    } catch {
      setStatus({ state: 'error', message: 'Your alert was not saved. Check your connection and try again.' });
    }
  }

  if (status.state === 'done') {
    return (
      <div role="status">
        <p className="text-lg font-bold text-white">{status.enabled ? 'Alert is on' : 'Alert saved, but paused'}</p>
        <p className="mt-2 text-sm leading-6 text-white/70">
          {status.enabled
            ? `We’ll message you when ${outcome.label} ${direction === 'above' ? 'reaches' : 'drops to'} ${formatCents(target / 100)}.`
            : 'Turn it on from your dashboard once you have room on your plan.'}
        </p>
        <div className="mt-5 grid gap-2">
          <Link href="/dashboard" className="flex h-11 items-center justify-center rounded-lg bg-cyan-500 text-sm font-semibold text-black hover:bg-cyan-400">View my alerts</Link>
          <Link href={`/workflow/${status.id}`} className="flex h-11 items-center justify-center rounded-lg border border-white/[0.12] text-sm font-medium text-white hover:bg-white/[0.06]">Add more channels</Link>
          <button type="button" className="h-9 text-sm text-white/60 hover:text-white" onClick={() => setStatus({ state: 'idle' })}>Set another alert</button>
        </div>
      </div>
    );
  }

  const sentence = direction ? `${direction === 'above' ? 'Rises to' : 'Drops to'} ${formatCents(target / 100)}` : 'Pick a different price';

  return (
    <form onSubmit={e => { e.preventDefault(); if (isSignedIn) save(true); else signUp(); }}>
      <h2 className="text-lg font-bold text-white">Set a price alert</h2>
      <p className="mt-1 truncate text-sm text-white/65">
        {outcome.label} <span className="tabular-nums">is {formatCents(outcome.price)} now</span>
      </p>

      <label htmlFor="alert-target" className="mt-5 block text-xs font-medium text-white/65">Alert me when it</label>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" aria-label="Lower the target by 1 cent" className={stepClass} onClick={() => onTarget(clampTarget(target - 1))}>−</button>
        <output htmlFor="alert-target" className="flex-1 text-center text-lg font-bold tabular-nums text-white">{sentence}</output>
        <button type="button" aria-label="Raise the target by 1 cent" className={stepClass} onClick={() => onTarget(clampTarget(target + 1))}>+</button>
      </div>
      <input id="alert-target" type="range" min={1} max={99} step={1} value={target} onChange={e => onTarget(Number(e.target.value))}
        aria-valuetext={sentence} className="mt-3 h-6 w-full cursor-pointer accent-amber-400" />
      <div className="mt-2 grid grid-cols-4 gap-2">
        {[-10, -5, 5, 10].map(delta => {
          const next = clampTarget(outcome.price * 100 + delta);
          const reachable = outcome.price * 100 + delta >= 1 && outcome.price * 100 + delta <= 99;
          return (
            <button key={delta} type="button" disabled={!reachable} onClick={() => onTarget(next)}
              className={`rounded-md border py-1.5 text-xs font-medium tabular-nums transition-colors disabled:opacity-30 ${target === next && reachable ? 'border-amber-400/60 bg-amber-400/10 text-amber-300' : 'border-white/[0.1] text-white/70 hover:bg-white/[0.06]'}`}>
              {delta > 0 ? `+${delta}` : `−${-delta}`}¢
            </button>
          );
        })}
      </div>

      <fieldset className="mt-5">
        <legend className="text-xs font-medium text-white/65">Send it to</legend>
        <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg border border-white/[0.1] p-1">
          {(['email', 'telegram'] as const).map(type => (
            <button key={type} type="button" aria-pressed={channel === type} onClick={() => setChannel(type)}
              className={`rounded-md py-2 text-sm font-medium ${channel === type ? 'bg-white/[0.12] text-white' : 'text-white/60 hover:text-white'}`}>
              {type === 'email' ? 'Email' : 'Telegram'}
            </button>
          ))}
        </div>
        {isSignedIn && channel === 'email' && (
          <input type="email" aria-label="Email address" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="mt-2" />
        )}
        {isSignedIn && channel === 'telegram' && (
          chats === null ? <p className="mt-2 text-xs text-white/60">Loading your chats…</p>
            : chats.length === 0 ? (
              <p className="mt-2 text-xs leading-5 text-white/65">No Telegram chat is connected yet. Add a Telegram step to a workflow on your <Link href="/dashboard" className="text-cyan-400 underline">dashboard</Link> to connect one.</p>
            ) : (
              <select aria-label="Telegram chat" value={chatId} onChange={e => setChatId(e.target.value)} className="mt-2">
                {chats.map(c => <option key={c.chatId} value={c.chatId}>{c.label}</option>)}
              </select>
            )
        )}
      </fieldset>

      <Button type="submit" variant="primary" className="mt-5 h-12 w-full text-base"
        disabled={!isLoaded || !direction || status.state === 'saving' || (isSignedIn && !delivery)}>
        {status.state === 'saving' ? 'Saving…' : isSignedIn ? 'Set alert' : 'Sign up free to set alert'}
      </Button>

      {status.state === 'limit' && (
        <div role="alert" className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/[0.07] p-3 text-xs leading-5 text-amber-100">
          {status.message}
          <div className="mt-2 flex gap-4 font-semibold">
            <Link href="/pricing" className="text-amber-300 underline">See Pro</Link>
            <button type="button" className="text-amber-300 underline" onClick={() => save(false)}>Save it paused</button>
          </div>
        </div>
      )}
      {status.state === 'error' && <p role="alert" className="mt-3 text-xs leading-5 text-red-300">{status.message}</p>}
      <p className="mt-3 text-center text-xs text-white/50">Free for one active alert. Checked at least every 5 minutes.</p>
    </form>
  );
}
