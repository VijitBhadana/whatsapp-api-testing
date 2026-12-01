'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { cx, formatPhone, formatTime } from '@/lib/format';
import type { ConversationView } from '@/lib/types';
import { useLiveEvents } from '../live-events-provider';
import { StatusTicks } from '../status-ticks';
import { EmptyState } from '../ui';
import { ChatThread } from './chat-thread';

export function InboxView() {
  const [conversations, setConversations] = useState<ConversationView[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await api.conversations();
      setConversations(list);
      setError(null);
      setSelected((current) => current ?? list[0]?.waId ?? null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Any message activity changes ordering / last message / 24h window → refresh (debounced).
  useLiveEvents((event) => {
    if (event.type === 'webhook.received') return;
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => void load(), 300);
  });

  const active = conversations.find((c) => c.waId === selected) ?? null;

  return (
    <div className="flex h-full">
      <section className="flex w-80 shrink-0 flex-col border-r border-line bg-surface">
        <header className="border-b border-line px-5 py-4">
          <h1 className="text-[15px] font-semibold text-ink">Inbox</h1>
          <p className="text-xs text-muted">Messages received through the webhook</p>
        </header>
        {error && <p className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <ul className="flex-1 overflow-y-auto">
          {conversations.length === 0 && !error && (
            <EmptyState title="No conversations yet">
              Send a WhatsApp message to your business number, or send a template from Setup & Send.
            </EmptyState>
          )}
          {conversations.map((c) => (
            <li key={c.waId}>
              <button
                onClick={() => setSelected(c.waId)}
                className={cx(
                  'flex w-full items-start gap-3 border-b border-line px-5 py-3 text-left transition-colors',
                  c.waId === selected ? 'bg-brand-soft' : 'hover:bg-canvas',
                )}
              >
                <Avatar name={c.profileName ?? c.waId} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-medium text-ink">{c.profileName ?? formatPhone(c.waId)}</p>
                    <span className="shrink-0 text-[11px] text-faint">{formatTime(c.lastMessageAt)}</span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted">
                    {c.lastMessage?.direction === 'OUTBOUND' && <StatusTicks status={c.lastMessage.status} />}
                    <span className="truncate">{c.lastMessage?.body ?? ''}</span>
                  </p>
                  {c.serviceWindowOpen && (
                    <span className="mt-1 inline-block text-[11px] font-medium text-brand">24h window open</span>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex min-w-0 flex-1 flex-col">
        {active ? (
          <ChatThread key={active.waId} conversation={active} />
        ) : (
          <div className="flex flex-1 items-center justify-center bg-chat">
            <EmptyState title="Select a conversation" />
          </div>
        )}
      </section>
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  const initials = name.replace(/[^\p{L}\d ]/gu, '').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand-strong">
      {initials || '#'}
    </span>
  );
}
