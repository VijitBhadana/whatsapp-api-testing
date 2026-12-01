'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatPhone, formatTime } from '@/lib/format';
import type { LiveEvent } from '@/lib/types';
import { useLiveEvents } from '../live-events-provider';
import { StatusTicks } from '../status-ticks';
import { Card, EmptyState } from '../ui';

type FeedItem = LiveEvent & { key: string };

function describe(event: LiveEvent): { title: string; detail: string } {
  switch (event.type) {
    case 'message.created': {
      const m = event.payload;
      const who = m.contactName ?? formatPhone(m.waId);
      return m.direction === 'INBOUND'
        ? { title: `Incoming ${m.type} from ${who}`, detail: m.body ?? '' }
        : { title: `Outgoing ${m.type} to ${who}`, detail: m.body ?? '' };
    }
    case 'message.updated':
      return {
        title: `Status → ${event.payload.status.toLowerCase()}`,
        detail: `${event.payload.body ?? ''} (${formatPhone(event.payload.waId)})`,
      };
    case 'webhook.received':
      return { title: `Webhook received (${event.payload.field ?? event.payload.object})`, detail: 'Signature verified' };
  }
}

export function ActivityFeed() {
  const [items, setItems] = useState<FeedItem[]>([]);

  useLiveEvents((event) => {
    setItems((prev) => [{ ...event, key: `${event.at}-${Math.random()}` }, ...prev].slice(0, 25));
  });

  return (
    <Card
      title="Live activity"
      description="Real-time stream from the backend (Server-Sent Events)."
      actions={
        <Link href="/webhooks" className="text-sm font-medium text-brand hover:underline">
          Webhook log →
        </Link>
      }
    >
      {items.length === 0 ? (
        <EmptyState title="Waiting for events">
          Send a message above, or message your business number from WhatsApp.
        </EmptyState>
      ) : (
        <ul className="-my-2 divide-y divide-line">
          {items.map((item) => {
            const { title, detail } = describe(item);
            return (
              <li key={item.key} className="flex items-start gap-3 py-2.5">
                <span className="mt-1 w-12 shrink-0 text-xs tabular-nums text-faint">{formatTime(item.at)}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                    {title}
                    {item.type === 'message.updated' && <StatusTicks status={item.payload.status} />}
                  </p>
                  {detail && <p className="truncate text-sm text-muted">{detail}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
