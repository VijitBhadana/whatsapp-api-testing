/**
 * The Cloud API expects recipients in international format. It accepts a
 * leading "+", but WhatsApp IDs (wa_id) in webhooks are digits only, so we
 * normalise to digits-only everywhere for consistent contact matching.
 *
 *   "+91 98765-43210"  ->  "919876543210"
 */
export function normalizePhoneNumber(input: string): string {
  return input.replace(/[^\d]/g, '');
}

/** E.164 allows up to 15 digits; country code never starts with 0. */
export const PHONE_NUMBER_REGEX = /^\+?[1-9][\d\s\-()]{6,20}$/;

export function isLikelyValidPhoneNumber(input: string): boolean {
  const digits = normalizePhoneNumber(input);
  return PHONE_NUMBER_REGEX.test(input.trim()) && digits.length >= 8 && digits.length <= 15;
}
