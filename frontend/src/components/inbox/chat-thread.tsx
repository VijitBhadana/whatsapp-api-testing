'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { cx, formatPhone, formatTime, timeUntil } from '@/lib/format';
import type { ConversationView, MessageView } from '@/lib/types';
import { useLiveEvents } from '../live-events-provider';
import { StatusTicks } from '../status-ticks';
import { Button, inputClass } from '../ui';

function upsert(list: MessageView[], message: MessageView): MessageView[] {
  const index = list.findIndex((m) => m.id === message.id);
  if (index === -1) {
    return [...list, message].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }
  const next = list.slice();
  next[index] = message;
  return next;
}

export function ChatThread({ conversation }: { conversation: ConversationView }) {
  const { waId } = conversation;
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<MessageView | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setMessages(await api.conversationMessages(waId));
    } catch (err) {
      setError((err as Error).message);
    }
  }, [waId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useLiveEvents((event) => {
    if ((event.type === 'message.created' || event.type === 'message.updated') && event.payload.waId === waId) {
      setMessages((list) => upsert(list, event.payload));
    }
  });

  async function send(kind: 'text' | 'template', e?: FormEvent) {
    e?.preventDefault();
    setSending(true);
    setError(null);
    try {
      const res =
        kind === 'text'
          ? await api.sendText({ to: waId, body: draft, ...(replyTo?.wamid ? { replyToMessageId: replyTo.wamid } : {}) })
          : await api.sendTemplate({ to: waId, templateName: 'hello_world', languageCode: 'en_US' });
      if (res.message) setMessages((list) => upsert(list, res.message!));
      if (kind === 'text') {
        setDraft('');
        setReplyTo(null);
      }
    } catch (err) {
      const hint = err instanceof ApiError ? err.body?.whatsapp?.hint : undefined;
      setError(`${(err as Error).message}${hint ? ` — ${hint}` : ''}`);
      void load(); // shows the stored FAILED attempt
    } finally {
      setSending(false);
    }
  }

  const byWamid = new Map(messages.filter((m) => m.wamid).map((m) => [m.wamid!, m]));

  return (
    <>
      <header className="flex items-center justify-between gap-4 border-b border-line bg-surface px-6 py-3.5">
        <div>
          <p className="text-[15px] font-semibold text-ink">{conversation.profileName ?? formatPhone(waId)}</p>
          <p className="text-xs text-muted">{formatPhone(waId)}</p>
        </div>
        {conversation.serviceWindowOpen ? (
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand-strong">
            Customer service window open · {timeUntil(conversation.serviceWindowExpiresAt)}
          </span>
        ) : (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
            Window closed · templates only
          </span>
        )}
      </header>

      <div className="flex-1 overflow-y-auto bg-chat px-6 py-5">
        <div className="mx-auto max-w-3xl space-y-2">
          {messages.map((m) => (
            <Bubble
              key={m.id}
              message={m}
              quoted={m.contextWamid ? byWamid.get(m.contextWamid) : undefined}
              onReply={m.direction === 'INBOUND' && m.wamid ? () => setReplyTo(m) : undefined}
            />
          ))}
          <div ref={bottomRef} />
        </div>
      </div>

      <footer className="border-t border-line bg-surface px-6 py-4">
        {error && <p className="mb-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700">{error}</p>}
        {conversation.serviceWindowOpen ? (
          <form onSubmit={(e) => send('text', e)} className="space-y-2">
            {replyTo && (
              <div className="flex items-center justify-between rounded-lg border-l-4 border-brand bg-canvas px-3 py-2 text-sm">
                <span className="truncate text-muted">Replying to: {replyTo.body}</span>
                <button type="button" className="ml-3 text-xs text-muted hover:text-ink" onClick={() => setReplyTo(null)}>
                  Cancel
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <input
                className={inputClass}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type a message"
                maxLength={4096}
                aria-label="Message"
              />
              <Button type="submit" disabled={sending || !draft.trim()}>
                {sending ? 'Sending…' : 'Send'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              More than 24h since this user last wrote (or they never did). WhatsApp only allows approved templates now.
            </p>
            <Button onClick={() => send('template')} disabled={sending}>
              {sending ? 'Sending…' : 'Send hello_world template'}
            </Button>
          </div>
        )}
      </footer>
    </>
  );
}

function Bubble({ message, quoted, onReply }: { message: MessageView; quoted?: MessageView; onReply?: () => void }) {
  const outbound = message.direction === 'OUTBOUND';
  return (
    <div className={cx('group flex', outbound ? 'justify-end' : 'justify-start')}>
      <div
        className={cx(
          'relative max-w-[75%] rounded-lg px-3 py-2 text-sm shadow-sm',
          outbound ? 'rounded-tr-none bg-bubble-out' : 'rounded-tl-none bg-surface',
          message.status === 'FAILED' && 'ring-1 ring-red-300',
        )}
      >
        {quoted && (
          <div className="mb-1.5 rounded border-l-4 border-brand bg-black/5 px-2 py-1 text-xs text-muted">
            {quoted.body}
          </div>
        )}
        <p className="whitespace-pre-wrap break-words text-ink">{message.body}</p>
        {message.status === 'FAILED' && message.error && (
          <p className="mt-1 text-xs text-red-700">
            {message.error.code ? `Error ${message.error.code}: ` : ''}
            {message.error.title}
            {message.error.hint && <span className="block text-red-800">💡 {message.error.hint}</span>}
          </p>
        )}
        <div className="mt-1 flex items-center justify-end gap-1 text-[11px] text-faint">
          {message.type !== 'text' && <span className="mr-auto uppercase tracking-wide">{message.type}</span>}
          {onReply && (
            <button onClick={onReply} className="mr-1 hidden text-brand hover:underline group-hover:inline">
              Reply
            </button>
          )}
          <span>{formatTime(message.timestamp)}</span>
          {outbound && <StatusTicks status={message.status} />}
        </div>
      </div>
    </div>
  );
}
