import type {
  ConversationView,
  HealthResponse,
  MessageDetail,
  MessageView,
  SendResult,
  SetupReport,
  WebhookEventRow,
  WhatsAppErrorBody,
} from './types';

/** Browser-side client. All calls go through the Next.js proxy at /api/backend. */
const BASE = '/api/backend';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: WhatsAppErrorBody | null,
  ) {
    const msg = body?.message;
    super(Array.isArray(msg) ? msg.join('; ') : (msg ?? `Request failed (${status})`));
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    cache: 'no-store',
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

const post = <T>(path: string, data: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(data) });

export const api = {
  health: () => request<HealthResponse>('health'),
  whatsappSetup: () => request<SetupReport>('health/whatsapp'),

  sendTemplate: (data: { to: string; templateName: string; languageCode: string; bodyParameters?: string[] }) =>
    post<SendResult>('messages/template', data),
  sendText: (data: { to: string; body: string; previewUrl?: boolean; replyToMessageId?: string }) =>
    post<SendResult>('messages/text', data),
  sendImage: (data: { to: string; imageUrl: string; caption?: string }) =>
    post<SendResult>('messages/image', data),

  message: (id: string) => request<MessageDetail>(`messages/${id}`),
  conversations: () => request<ConversationView[]>('conversations'),
  conversationMessages: (waId: string) =>
    request<MessageView[]>(`conversations/${encodeURIComponent(waId)}/messages?limit=200`),
  webhookEvents: (limit = 50) => request<WebhookEventRow[]>(`webhook-events?limit=${limit}`),
};

export const EVENTS_URL = `${BASE}/events/stream`;
