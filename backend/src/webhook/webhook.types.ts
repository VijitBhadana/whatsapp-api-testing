/**
 * Webhook payload for the `messages` field of a WhatsApp Business Account.
 * https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/payload-examples
 */

export interface WebhookPayload {
  object: string; // 'whatsapp_business_account'
  entry?: WebhookEntry[];
}

export interface WebhookEntry {
  id: string; // WABA ID
  changes?: WebhookChange[];
}

export interface WebhookChange {
  field: string; // 'messages'
  value: MessagesChangeValue;
}

export interface MessagesChangeValue {
  messaging_product: 'whatsapp';
  metadata: { display_phone_number: string; phone_number_id: string };
  contacts?: Array<{ wa_id: string; profile?: { name?: string } }>;
  messages?: InboundMessage[];
  statuses?: StatusUpdate[];
  errors?: WebhookError[];
}

export interface WebhookError {
  code: number;
  title: string;
  message?: string;
  error_data?: { details?: string };
}

interface MediaObject {
  id: string;
  mime_type?: string;
  sha256?: string;
  caption?: string;
  filename?: string;
}

export interface InboundMessage {
  from: string;
  id: string;
  timestamp: string; // unix seconds
  type: string;
  context?: { from?: string; id?: string; forwarded?: boolean };
  text?: { body: string };
  image?: MediaObject;
  video?: MediaObject;
  audio?: MediaObject & { voice?: boolean };
  document?: MediaObject;
  sticker?: MediaObject & { animated?: boolean };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  contacts?: Array<{ name?: { formatted_name?: string } }>;
  button?: { text: string; payload: string };
  interactive?: {
    type: 'button_reply' | 'list_reply' | string;
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string; description?: string };
  };
  reaction?: { message_id: string; emoji?: string };
  system?: { body?: string };
  errors?: WebhookError[];
}

export interface StatusUpdate {
  id: string; // wamid of OUR outbound message
  status: 'sent' | 'delivered' | 'read' | 'failed' | string;
  timestamp: string;
  recipient_id: string;
  conversation?: { id: string; origin?: { type: string }; expiration_timestamp?: string };
  pricing?: { billable?: boolean; pricing_model?: string; category?: string; type?: string };
  errors?: WebhookError[];
}
