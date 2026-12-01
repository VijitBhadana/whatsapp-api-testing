import { EnvironmentVariables } from './env.validation';

/** Strongly typed, grouped view over the validated environment. */
export interface AppConfig {
  app: {
    env: string;
    port: number;
    corsOrigins: string[];
    apiKey: string;
  };
  meta: {
    graphApiVersion: string;
    appId?: string;
    appSecret: string;
  };
  whatsapp: {
    accessToken: string;
    phoneNumberId: string;
    businessAccountId: string;
    webhookVerifyToken: string;
    markInboundAsRead: boolean;
    autoReplyEnabled: boolean;
  };
}

export function buildConfig(env: EnvironmentVariables): AppConfig {
  return {
    app: {
      env: env.NODE_ENV,
      port: env.PORT,
      corsOrigins: env.CORS_ORIGINS.split(',')
        .map((o) => o.trim())
        .filter(Boolean),
      apiKey: env.API_KEY,
    },
    meta: {
      graphApiVersion: env.META_GRAPH_API_VERSION,
      appId: env.META_APP_ID || undefined,
      appSecret: env.META_APP_SECRET,
    },
    whatsapp: {
      accessToken: env.WHATSAPP_ACCESS_TOKEN,
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
      businessAccountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID,
      webhookVerifyToken: env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
      markInboundAsRead: env.WHATSAPP_MARK_INBOUND_AS_READ,
      autoReplyEnabled: env.WHATSAPP_AUTO_REPLY_ENABLED,
    },
  };
}
