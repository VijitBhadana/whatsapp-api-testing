import { WhatsAppApiError } from './whatsapp-api.error';
import {
  BusinessAccountInfo,
  DebugTokenData,
  GraphErrorBody,
  GraphList,
  MessageTemplate,
  OutboundMessagePayload,
  PhoneNumberInfo,
  SendMessageResponse,
  SubscribedApp,
  TemplateComponent,
} from './whatsapp.types';

export interface WhatsAppClientOptions {
  graphApiVersion: string;
  accessToken: string;
  phoneNumberId: string;
  businessAccountId: string;
  appId?: string;
  appSecret?: string;
  /** Override for tests. Defaults to https://graph.facebook.com */
  baseUrl?: string;
  timeoutMs?: number;
}

type HttpMethod = 'GET' | 'POST' | 'DELETE';

interface RequestOptions {
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  /** Use a different token than the configured access token (e.g. app token). */
  accessToken?: string;
}

/**
 * Thin, dependency-free client for Meta's official WhatsApp Cloud API
 * (graph.facebook.com). It deliberately has no NestJS dependencies so the same
 * class is used by the HTTP server *and* by the CLI verification scripts.
 */
export class WhatsAppCloudApiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(
    private readonly options: WhatsAppClientOptions,
    private readonly fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis),
  ) {
    this.baseUrl = (options.baseUrl ?? 'https://graph.facebook.com').replace(/\/$/, '');
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  get phoneNumberId(): string {
    return this.options.phoneNumberId;
  }

  get businessAccountId(): string {
    return this.options.businessAccountId;
  }

  get graphApiVersion(): string {
    return this.options.graphApiVersion;
  }

  // ── Messaging ──────────────────────────────────────────────────────────────

  sendMessage(payload: OutboundMessagePayload): Promise<SendMessageResponse> {
    return this.request<SendMessageResponse>('POST', `/${this.options.phoneNumberId}/messages`, {
      body: payload,
    });
  }

  sendText(
    to: string,
    body: string,
    opts: { previewUrl?: boolean; replyToMessageId?: string } = {},
  ): Promise<SendMessageResponse> {
    return this.sendMessage(WhatsAppCloudApiClient.buildText(to, body, opts));
  }

  sendTemplate(
    to: string,
    name: string,
    languageCode: string,
    components?: TemplateComponent[],
  ): Promise<SendMessageResponse> {
    return this.sendMessage(
      WhatsAppCloudApiClient.buildTemplate(to, name, languageCode, components),
    );
  }

  /** Marks an inbound message as read (shows blue ticks to the sender). */
  markAsRead(messageId: string): Promise<{ success: boolean }> {
    return this.request('POST', `/${this.options.phoneNumberId}/messages`, {
      body: { messaging_product: 'whatsapp', status: 'read', message_id: messageId },
    });
  }

  // ── Payload builders (pure, unit-tested) ───────────────────────────────────

  static buildText(
    to: string,
    body: string,
    opts: { previewUrl?: boolean; replyToMessageId?: string } = {},
  ): OutboundMessagePayload {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { body, preview_url: opts.previewUrl ?? false },
      ...(opts.replyToMessageId ? { context: { message_id: opts.replyToMessageId } } : {}),
    };
  }

  static buildTemplate(
    to: string,
    name: string,
    languageCode: string,
    components?: TemplateComponent[],
  ): OutboundMessagePayload {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name,
        language: { code: languageCode },
        ...(components && components.length > 0 ? { components } : {}),
      },
    };
  }

  static buildImage(to: string, link: string, caption?: string): OutboundMessagePayload {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'image',
      image: { link, ...(caption ? { caption } : {}) },
    };
  }

  // ── Account / setup inspection ─────────────────────────────────────────────

  getPhoneNumber(): Promise<PhoneNumberInfo> {
    return this.request<PhoneNumberInfo>('GET', `/${this.options.phoneNumberId}`, {
      query: {
        fields:
          'id,display_phone_number,verified_name,quality_rating,code_verification_status,platform_type,throughput',
      },
    });
  }

  getBusinessAccount(): Promise<BusinessAccountInfo> {
    return this.request<BusinessAccountInfo>('GET', `/${this.options.businessAccountId}`, {
      query: { fields: 'id,name,currency,timezone_id,message_template_namespace' },
    });
  }

  listPhoneNumbers(): Promise<GraphList<PhoneNumberInfo>> {
    return this.request('GET', `/${this.options.businessAccountId}/phone_numbers`, {
      query: { fields: 'id,display_phone_number,verified_name,quality_rating' },
    });
  }

  listTemplates(limit = 50): Promise<GraphList<MessageTemplate>> {
    return this.request('GET', `/${this.options.businessAccountId}/message_templates`, {
      query: { fields: 'id,name,status,language,category', limit },
    });
  }

  /** Apps subscribed to this WABA's webhooks. Our app must be listed to receive events. */
  getSubscribedApps(): Promise<GraphList<SubscribedApp>> {
    return this.request('GET', `/${this.options.businessAccountId}/subscribed_apps`);
  }

  /** Subscribes the app that owns the access token to this WABA's webhooks. */
  subscribeAppToWaba(): Promise<{ success: boolean }> {
    return this.request('POST', `/${this.options.businessAccountId}/subscribed_apps`);
  }

  /**
   * Inspects the access token (validity, expiry, granted scopes) using an app
   * access token (APP_ID|APP_SECRET). Requires appId and appSecret.
   */
  async debugToken(): Promise<DebugTokenData> {
    const { appId, appSecret, accessToken } = this.options;
    if (!appId || !appSecret) {
      throw new Error('META_APP_ID and META_APP_SECRET are required to inspect the token');
    }
    const res = await this.request<{ data: DebugTokenData }>('GET', '/debug_token', {
      query: { input_token: accessToken },
      accessToken: `${appId}|${appSecret}`,
    });
    return res.data;
  }

  // ── Transport ──────────────────────────────────────────────────────────────

  private async request<T>(
    method: HttpMethod,
    path: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}/${this.options.graphApiVersion}${path}`);
    for (const [key, value] of Object.entries(opts.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method,
        headers: {
          Authorization: `Bearer ${opts.accessToken ?? this.options.accessToken}`,
          ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new WhatsAppApiError(
        503,
        undefined,
        `Could not reach the WhatsApp Cloud API: ${reason}`,
      );
    }

    const text = await response.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = undefined;
    }

    if (!response.ok) {
      throw new WhatsAppApiError(response.status, json as GraphErrorBody | undefined);
    }
    return json as T;
  }
}
