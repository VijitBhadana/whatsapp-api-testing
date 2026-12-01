'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { cx, formatTime } from '@/lib/format';
import type { MessageStatus, MessageView, SendResult, WhatsAppErrorBody } from '@/lib/types';
import { useLiveEvents } from '../live-events-provider';
import { Button, Card, Field, inputClass, JsonView } from '../ui';

type Mode = 'template' | 'text' | 'image';

const MODES: Array<{ id: Mode; label: string; note: string }> = [
  {
    id: 'template',
    label: 'Template',
    note: 'Business-initiated. Works any time — use this first (hello_world is pre-approved).',
  },
  {
    id: 'text',
    label: 'Text',
    note: 'Free-form. Only within 24h of the recipient’s last message (customer service window).',
  },
  { id: 'image', label: 'Image', note: 'Media by public HTTPS link. 24h window applies.' },
];

const RECIPIENT_KEY = 'wa-console:recipient';

export function SendMessageForm() {
  const [mode, setMode] = useState<Mode>('template');
  const [to, setTo] = useState('');
  const [templateName, setTemplateName] = useState('hello_world');
  const [languageCode, setLanguageCode] = useState('en_US');
  const [params, setParams] = useState('');
  const [text, setText] = useState('Hello from my WhatsApp Cloud API integration 👋');
  const [imageUrl, setImageUrl] = useState('');
  const [caption, setCaption] = useState('');

  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);
  const [tracked, setTracked] = useState<MessageView | null>(null);
  const [error, setError] = useState<WhatsAppErrorBody | { message: string } | null>(null);

  useEffect(() => {
    setTo(localStorage.getItem(RECIPIENT_KEY) ?? '');
  }, []);

  // Follow the sent message's status as webhooks arrive.
  useLiveEvents((event) => {
    if (event.type === 'message.updated' && tracked && event.payload.id === tracked.id) {
      setTracked(event.payload);
    }
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    setResult(null);
    setTracked(null);
    localStorage.setItem(RECIPIENT_KEY, to);
    try {
      let res: SendResult;
      if (mode === 'template') {
        const bodyParameters = params
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        res = await api.sendTemplate({
          to,
          templateName,
          languageCode,
          ...(bodyParameters.length ? { bodyParameters } : {}),
        });
      } else if (mode === 'text') {
        res = await api.sendText({ to, body: text });
      } else {
        res = await api.sendImage({ to, imageUrl, ...(caption ? { caption } : {}) });
      }
      setResult(res);
      setTracked(res.message);
    } catch (err) {
      setError(err instanceof ApiError && err.body ? err.body : { message: (err as Error).message });
    } finally {
      setSending(false);
    }
  }

  const current = MODES.find((m) => m.id === mode)!;

  return (
    <Card title="Send a test message" description="POST /{phone-number-id}/messages via the NestJS backend.">
      <div className="mb-5 inline-flex rounded-lg border border-line bg-canvas p-1" role="tablist">
        {MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => setMode(m.id)}
            className={cx(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              mode === m.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="-mt-2 mb-4 text-xs text-muted">{current.note}</p>

      <form onSubmit={onSubmit} className="space-y-4">
        <Field
          label="Recipient"
          hint="International format, e.g. 919876543210. With Meta's test number, the recipient must be in the allowed list (max 5)."
        >
          <input className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} placeholder="919876543210" required inputMode="tel" />
        </Field>

        {mode === 'template' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Template name">
              <input className={inputClass} value={templateName} onChange={(e) => setTemplateName(e.target.value)} required />
            </Field>
            <Field label="Language code">
              <input className={inputClass} value={languageCode} onChange={(e) => setLanguageCode(e.target.value)} required />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Body parameters (optional)" hint="Comma separated values for {{1}}, {{2}}… — leave empty for hello_world.">
                <input className={inputClass} value={params} onChange={(e) => setParams(e.target.value)} />
              </Field>
            </div>
          </div>
        )}

        {mode === 'text' && (
          <Field label="Message">
            <textarea className={cx(inputClass, 'min-h-24')} value={text} onChange={(e) => setText(e.target.value)} maxLength={4096} required />
          </Field>
        )}

        {mode === 'image' && (
          <>
            <Field label="Image URL (https)">
              <input className={inputClass} value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} type="url" placeholder="https://…/photo.jpg" required />
            </Field>
            <Field label="Caption (optional)">
              <input className={inputClass} value={caption} onChange={(e) => setCaption(e.target.value)} />
            </Field>
          </>
        )}

        <Button type="submit" disabled={sending || !to}>
          {sending ? 'Sending…' : 'Send message'}
        </Button>
      </form>

      {error && <ErrorPanel error={error} />}

      {result && (
        <div className="mt-6 space-y-4">
          {result.warning && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{result.warning}</div>
          )}
          {tracked && <DeliveryTimeline message={tracked} />}
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-faint">Cloud API response</p>
            <JsonView value={result.apiResponse} />
          </div>
        </div>
      )}
    </Card>
  );
}

function ErrorPanel({ error }: { error: WhatsAppErrorBody | { message: string } }) {
  const wa = 'whatsapp' in error ? error.whatsapp : undefined;
  const message = Array.isArray(error.message) ? error.message.join('; ') : error.message;
  return (
    <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm">
      <p className="font-medium text-red-800">{message}</p>
      {wa && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-red-700">
          {wa.code !== undefined && (<><dt className="font-medium">Meta code</dt><dd>{wa.code}</dd></>)}
          {wa.details && (<><dt className="font-medium">Details</dt><dd>{wa.details}</dd></>)}
          {wa.fbtraceId && (<><dt className="font-medium">fbtrace_id</dt><dd className="font-mono text-xs">{wa.fbtraceId}</dd></>)}
        </dl>
      )}
      {wa?.hint && <p className="mt-3 rounded-md bg-white/70 p-2 text-red-800">💡 {wa.hint}</p>}
    </div>
  );
}

const STEPS: Array<{ status: MessageStatus; label: string; source: string }> = [
  { status: 'QUEUED', label: 'Accepted', source: 'API response (wamid)' },
  { status: 'SENT', label: 'Sent', source: 'webhook' },
  { status: 'DELIVERED', label: 'Delivered', source: 'webhook' },
  { status: 'READ', label: 'Read', source: 'webhook' },
];
const ORDER: Record<MessageStatus, number> = { QUEUED: 0, SENT: 1, DELIVERED: 2, READ: 3, FAILED: -1, RECEIVED: -1 };

function DeliveryTimeline({ message }: { message: MessageView }) {
  const reached = ORDER[message.status];
  return (
    <div className="rounded-lg border border-line p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-medium text-ink">Delivery tracking</p>
        <code className="max-w-[60%] truncate font-mono text-[11px] text-faint" title={message.wamid ?? ''}>
          {message.wamid}
        </code>
      </div>
      {message.status === 'FAILED' ? (
        <div className="text-sm text-red-700">
          Failed{message.error?.code ? ` (code ${message.error.code})` : ''}: {message.error?.title}
          {message.error?.details ? ` — ${message.error.details}` : ''}
          {message.error?.hint && <p className="mt-1 text-red-800">💡 {message.error.hint}</p>}
        </div>
      ) : (
        <ol className="grid grid-cols-4 gap-2">
          {STEPS.map((step, i) => {
            const done = i <= reached;
            return (
              <li key={step.status} className="text-center">
                <div className={cx('mx-auto mb-1.5 h-1.5 rounded-full', done ? 'bg-brand' : 'bg-line')} />
                <p className={cx('text-xs font-medium', done ? 'text-ink' : 'text-faint')}>{step.label}</p>
                <p className="text-[11px] text-faint">{step.source}</p>
              </li>
            );
          })}
        </ol>
      )}
      <p className="mt-3 text-xs text-muted">
        Last update {formatTime(message.statusUpdatedAt ?? message.timestamp)} — statuses arrive live through the
        webhook; if this stays at “Accepted”, the webhook is not reaching the backend.
      </p>
    </div>
  );
}
