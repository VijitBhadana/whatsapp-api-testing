// Mirrors the response shapes of the NestJS backend.

export type MessageStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'RECEIVED';
export type MessageDirection = 'INBOUND' | 'OUTBOUND';

export interface MessageView {
  id: string;
  wamid: string | null;
  waId: string;
  contactName: string | null;
  direction: MessageDirection;
  type: string;
  body: string | null;
  status: MessageStatus;
  timestamp: string;
  statusUpdatedAt: string | null;
  contextWamid: string | null;
  error: { code: number | null; title: string | null; details: string | null; hint?: string } | null;
}

export interface MessageDetail extends MessageView {
  payload: unknown;
  statusHistory: Array<{
    status: string;
    timestamp: string;
    errors: unknown;
    conversation: unknown;
    pricing: unknown;
  }>;
}

export interface ConversationView {
  waId: string;
  profileName: string | null;
  lastMessageAt: string | null;
  lastInboundAt: string | null;
  serviceWindowOpen: boolean;
  serviceWindowExpiresAt: string | null;
  lastMessage: MessageView | null;
}

export interface SendMessageResponse {
  messaging_product: 'whatsapp';
  contacts: Array<{ input: string; wa_id: string }>;
  messages: Array<{ id: string; message_status?: string }>;
}

export interface SendResult {
  message: MessageView | null;
  apiResponse: SendMessageResponse;
  warning?: string;
}

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'skip';

export interface SetupReport {
  ok: boolean;
  graphApiVersion: string;
  phoneNumberId: string;
  businessAccountId: string;
  checkedAt: string;
  checks: Array<{ id: string; label: string; status: CheckStatus; detail: string; data?: unknown }>;
  config: { markInboundAsRead: boolean; autoReplyEnabled: boolean; webhookPath: string };
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  database: 'up' | 'down';
  timestamp: string;
}

export interface WebhookEventRow {
  id: string;
  object: string;
  field: string | null;
  payload: unknown;
  processed: boolean;
  error: string | null;
  receivedAt: string;
  processedAt: string | null;
}

export type LiveEvent =
  | { type: 'message.created'; payload: MessageView; at: string }
  | { type: 'message.updated'; payload: MessageView; at: string }
  | {
      type: 'webhook.received';
      payload: { id: string | null; object: string; field: string | null; payload: unknown; receivedAt: string };
      at: string;
    };

export interface WhatsAppErrorBody {
  statusCode: number;
  message: string | string[];
  error?: string;
  whatsapp?: {
    message: string;
    httpStatus: number;
    code?: number;
    subcode?: number;
    type?: string;
    details?: string;
    fbtraceId?: string;
    hint?: string;
  };
}
