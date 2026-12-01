import 'dotenv/config';
import { WhatsAppCloudApiClient } from '../whatsapp/whatsapp-cloud-api.client';

export const c = {
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
};

const REQUIRED = [
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WHATSAPP_BUSINESS_ACCOUNT_ID',
] as const;

/** Builds a client from backend/.env for the standalone CLI scripts. */
export function clientFromEnv(): WhatsAppCloudApiClient {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(c.red(`Missing in backend/.env: ${missing.join(', ')}`));
    process.exit(1);
  }
  return new WhatsAppCloudApiClient({
    graphApiVersion: process.env.META_GRAPH_API_VERSION || 'v24.0',
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN!,
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID!,
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID!,
    appId: process.env.META_APP_ID || undefined,
    appSecret: process.env.META_APP_SECRET || undefined,
  });
}
