import { GraphErrorBody } from './whatsapp.types';

/**
 * Human friendly hints for the error codes you are most likely to hit while
 * setting up the Cloud API. Full list:
 * https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes
 */
const ERROR_HINTS: Record<number, string> = {
  0: 'Authentication exception — the access token is invalid. Generate a new one.',
  10: 'Permission denied — the token lacks whatsapp_business_messaging / whatsapp_business_management, or the phone number is not added to this app.',
  100: 'Invalid parameter — check the phone number ID, recipient format, or message payload.',
  190: 'Access token expired or invalid. Temporary tokens last 24h — generate a new one or use a System User token.',
  368: 'Temporarily blocked for policy violations.',
  130429: 'Throughput rate limit reached for this phone number. Slow down.',
  131000: 'Something went wrong on the WhatsApp side. Retry later.',
  131008: 'A required parameter is missing.',
  131009: 'A parameter value is invalid.',
  131026:
    'Message undeliverable — the recipient may not have WhatsApp, or has not accepted the latest Terms of Service.',
  131030:
    'Recipient phone number is not in the allowed list. With the test number, add the recipient under WhatsApp → API Setup → "To" → Manage phone number list.',
  131031: 'Business account has been locked.',
  131042: 'Business eligibility / payment issue on the WABA.',
  131047:
    'More than 24 hours have passed since the customer last replied. Free-form messages are only allowed inside the 24h customer service window — send an approved template (e.g. hello_world) instead.',
  131051: 'Unsupported message type.',
  131056: 'Too many messages sent to this recipient in a short period (pair rate limit).',
  132000: 'Template parameter count does not match the template definition.',
  132001: 'Template does not exist in this language, or is not approved.',
  132005: 'Translated template text is too long.',
  132007: 'Template content violates WhatsApp policy.',
  132012: 'Template parameter format mismatch.',
  133010: 'Phone number is not registered on the Cloud API.',
};

export class WhatsAppApiError extends Error {
  readonly httpStatus: number;
  readonly code?: number;
  readonly subcode?: number;
  readonly type?: string;
  readonly details?: string;
  readonly fbtraceId?: string;
  readonly hint?: string;

  constructor(httpStatus: number, body: Partial<GraphErrorBody> | undefined, fallback?: string) {
    const err = body?.error;
    super(err?.message ?? fallback ?? `WhatsApp API request failed with HTTP ${httpStatus}`);
    this.name = 'WhatsAppApiError';
    this.httpStatus = httpStatus;
    this.code = err?.code;
    this.subcode = err?.error_subcode;
    this.type = err?.type;
    this.details = err?.error_data?.details ?? err?.error_user_msg;
    this.fbtraceId = err?.fbtrace_id;
    this.hint = err?.code !== undefined ? ERROR_HINTS[err.code] : undefined;
  }

  toJSON() {
    return {
      message: this.message,
      httpStatus: this.httpStatus,
      code: this.code,
      subcode: this.subcode,
      type: this.type,
      details: this.details,
      fbtraceId: this.fbtraceId,
      hint: this.hint,
    };
  }
}

export function hintForErrorCode(code: number | undefined): string | undefined {
  return code === undefined ? undefined : ERROR_HINTS[code];
}
