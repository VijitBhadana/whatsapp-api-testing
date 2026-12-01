import { Contact, Message } from '@prisma/client';
import { hintForErrorCode } from '../whatsapp/whatsapp-api.error';
import { serviceWindowExpiresAt } from './message-status.util';

export interface MessageView {
  id: string;
  wamid: string | null;
  waId: string;
  contactName: string | null;
  direction: Message['direction'];
  type: string;
  body: string | null;
  status: Message['status'];
  timestamp: string;
  statusUpdatedAt: string | null;
  contextWamid: string | null;
  error: {
    code: number | null;
    title: string | null;
    details: string | null;
    hint?: string;
  } | null;
}

export function toMessageView(message: Message, contact: Contact): MessageView {
  const hasError = message.errorCode !== null || message.errorTitle !== null;
  return {
    id: message.id,
    wamid: message.wamid,
    waId: contact.waId,
    contactName: contact.profileName,
    direction: message.direction,
    type: message.type,
    body: message.body,
    status: message.status,
    timestamp: message.timestamp.toISOString(),
    statusUpdatedAt: message.statusUpdatedAt?.toISOString() ?? null,
    contextWamid: message.contextWamid,
    error: hasError
      ? {
          code: message.errorCode,
          title: message.errorTitle,
          details: message.errorDetails,
          hint: hintForErrorCode(message.errorCode ?? undefined),
        }
      : null,
  };
}

export interface ConversationView {
  waId: string;
  profileName: string | null;
  lastMessageAt: string | null;
  lastInboundAt: string | null;
  /** True while the 24h customer service window is open (free-form messages allowed). */
  serviceWindowOpen: boolean;
  serviceWindowExpiresAt: string | null;
  lastMessage: MessageView | null;
}

export function toConversationView(
  contact: Contact & { messages: Message[] },
  now = new Date(),
): ConversationView {
  const expiresAt = serviceWindowExpiresAt(contact.lastInboundAt);
  const last = contact.messages[0];
  return {
    waId: contact.waId,
    profileName: contact.profileName,
    lastMessageAt: contact.lastMessageAt?.toISOString() ?? null,
    lastInboundAt: contact.lastInboundAt?.toISOString() ?? null,
    serviceWindowOpen: !!expiresAt && expiresAt > now,
    serviceWindowExpiresAt: expiresAt?.toISOString() ?? null,
    lastMessage: last ? toMessageView(last, contact) : null,
  };
}
