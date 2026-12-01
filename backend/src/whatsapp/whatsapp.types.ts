/**
 * Types for the parts of the WhatsApp Cloud API (Graph API) we use.
 * Reference: https://developers.facebook.com/docs/whatsapp/cloud-api/reference/messages
 */

// ── Outbound message payloads (POST /{phone-number-id}/messages) ─────────────

interface BaseOutbound {
  messaging_product: 'whatsapp';
  recipient_type: 'individual';
  to: string;
  /** Reply to (quote) a previous message. */
  context?: { message_id: string };
}

export interface TextOutbound extends BaseOutbound {
  type: 'text';
  text: { body: string; preview_url?: boolean };
}

export interface TemplateParameter {
  type: 'text';
  text: string;
}

export interface TemplateComponent {
  type: 'header' | 'body' | 'button';
  sub_type?: 'quick_reply' | 'url';
  index?: string;
  parameters: TemplateParameter[];
}

export interface TemplateOutbound extends BaseOutbound {
  type: 'template';
  template: {
    name: string;
    language: { code: string };
    components?: TemplateComponent[];
  };
}

export interface ImageOutbound extends BaseOutbound {
  type: 'image';
  image: { link: string; caption?: string };
}

export type OutboundMessagePayload = TextOutbound | TemplateOutbound | ImageOutbound;

/** Successful response of POST /{phone-number-id}/messages */
export interface SendMessageResponse {
  messaging_product: 'whatsapp';
  contacts: Array<{ input: string; wa_id: string }>;
  messages: Array<{ id: string; message_status?: 'accepted' | 'held_for_quality_assessment' }>;
}

// ── Read endpoints ───────────────────────────────────────────────────────────

export interface PhoneNumberInfo {
  id: string;
  display_phone_number: string;
  verified_name: string;
  quality_rating?: string;
  code_verification_status?: string;
  platform_type?: string;
  throughput?: { level: string };
}

export interface BusinessAccountInfo {
  id: string;
  name: string;
  currency?: string;
  timezone_id?: string;
  message_template_namespace?: string;
}

export interface MessageTemplate {
  id: string;
  name: string;
  status: string;
  language: string;
  category: string;
}

export interface SubscribedApp {
  whatsapp_business_api_data?: { id: string; name: string; link?: string };
}

export interface DebugTokenData {
  app_id: string;
  type: string;
  application: string;
  expires_at: number;
  data_access_expires_at?: number;
  is_valid: boolean;
  scopes: string[];
  granular_scopes?: Array<{ scope: string; target_ids?: string[] }>;
}

export interface GraphList<T> {
  data: T[];
  paging?: { cursors?: { before: string; after: string }; next?: string };
}

/** Error envelope returned by the Graph API on non-2xx responses. */
export interface GraphErrorBody {
  error: {
    message: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    error_user_title?: string;
    error_user_msg?: string;
    error_data?: { messaging_product?: string; details?: string };
    fbtrace_id?: string;
  };
}
