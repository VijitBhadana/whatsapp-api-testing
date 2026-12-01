'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { cx, formatDateTime } from '@/lib/format';
import type { WebhookEventRow } from '@/lib/types';
import { useLiveEvents } from '../live-events-provider';
import { Badge, Button, Card, EmptyState, JsonView } from '../ui';

/** Short summary of what a `messages` webhook contains. */
function summarize(payload: unknown): string {
  const value = (payload as { entry?: Array<{ changes?: Array<{ value?: Record<string, unknown[]> }> }> })
    ?.entry?.[0]?.changes?.[0]?.value;
  if (!value) return '';
  const parts: string[] = [];
  const messages = value.messages as Array<{ type: string; from: string }> | undefined;
  const statuses = value.statuses as Array<{ status: string }> | undefined;
  if (messages?.length) parts.push(`${messages.length} message(s): ${messages.map((m) => `${m.type} from +${m.from}`).join(', ')}`);
  if (statuses?.length) parts.push(`status: ${statuses.map((s) => s.status).join(', ')}`);
  if (value.errors?.length) parts.push(`${value.errors.length} error(s)`);
  return parts.join(' · ');
}

export function WebhookLog() {
  const [events, setEvents] = useState<WebhookEventRow[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setEvents(await api.webhookEvents(100));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveEvents((event) => {
    if (event.type !== 'webhook.received') return;
    const p = event.payload;
    const row: WebhookEventRow = {
      id: p.id ?? `live-${event.at}`,
      object: p.object,
      field: p.field,
      payload: p.payload,
      processed: true,
      error: null,
      receivedAt: p.receivedAt,
      processedAt: null,
    };
    setEvents((list) => [row, ...list.filter((e) => e.id !== row.id)].slice(0, 200));
  });

  return (
    <Card
      title={`Deliveries (${events.length})`}
      actions={
        <Button variant="secondary" onClick={load} disabled={loading}>
          Refresh
        </Button>
      }
    >
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {events.length === 0 && !loading ? (
        <EmptyState title="No webhook deliveries yet">
          Configure the callback URL in Meta (WhatsApp → Configuration), subscribe to the <code>messages</code> field,
          then send a message to your business number.
        </EmptyState>
      ) : (
        <ul className="-my-2 divide-y divide-line">
          {events.map((e) => (
            <li key={e.id} className="py-2">
              <button
                onClick={() => setOpen(open === e.id ? null : e.id)}
                className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-canvas"
                aria-expanded={open === e.id}
              >
                <span className={cx('text-xs text-faint transition-transform', open === e.id && 'rotate-90')}>▶</span>
                <span className="w-40 shrink-0 text-xs tabular-nums text-muted">{formatDateTime(e.receivedAt)}</span>
                <Badge tone="blue">{e.field ?? e.object}</Badge>
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{summarize(e.payload)}</span>
                {e.error ? <Badge tone="red">error</Badge> : <Badge tone="green">verified</Badge>}
              </button>
              {open === e.id && (
                <div className="mt-2 px-2">
                  {e.error && <p className="mb-2 text-sm text-red-700">Processing error: {e.error}</p>}
                  <JsonView value={e.payload} className="max-h-[32rem]" />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
