import { WhatsAppApiError } from './whatsapp-api.error';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client';

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'skip';

export interface SetupCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
  data?: unknown;
}

export interface SetupReport {
  ok: boolean;
  graphApiVersion: string;
  phoneNumberId: string;
  businessAccountId: string;
  checkedAt: string;
  checks: SetupCheck[];
}

const REQUIRED_SCOPES = ['whatsapp_business_messaging', 'whatsapp_business_management'];

function describeError(err: unknown): string {
  if (err instanceof WhatsAppApiError) {
    return [err.message, err.code !== undefined ? `(code ${err.code})` : '', err.hint ?? '']
      .filter(Boolean)
      .join(' ');
  }
  return err instanceof Error ? err.message : String(err);
}

async function run(
  id: string,
  label: string,
  fn: () => Promise<Omit<SetupCheck, 'id' | 'label'>>,
): Promise<SetupCheck> {
  try {
    return { id, label, ...(await fn()) };
  } catch (err) {
    return { id, label, status: 'fail', detail: describeError(err) };
  }
}

/**
 * Verifies, against the live Graph API, that every piece of the WhatsApp
 * Cloud API setup is in place: token, phone number, WABA, templates and the
 * webhook subscription. Used by GET /api/health/whatsapp and `npm run verify:setup`.
 */
export async function runSetupChecks(
  client: WhatsAppCloudApiClient,
  opts: { appId?: string; canDebugToken: boolean },
): Promise<SetupReport> {
  const checks = await Promise.all([
    run('access_token', 'Access token', async () => {
      if (!opts.canDebugToken) {
        return { status: 'skip', detail: 'Set META_APP_ID and META_APP_SECRET to inspect token expiry and scopes' };
      }
      const t = await client.debugToken();
      if (!t.is_valid) return { status: 'fail', detail: 'Token is not valid', data: t };
      const missing = REQUIRED_SCOPES.filter((s) => !t.scopes.includes(s));
      const expires =
        t.expires_at === 0
          ? 'never expires'
          : `expires ${new Date(t.expires_at * 1000).toISOString()}`;
      if (missing.length) {
        return { status: 'fail', detail: `Missing permissions: ${missing.join(', ')}`, data: t };
      }
      const temporary = t.expires_at !== 0 && t.expires_at * 1000 - Date.now() < 25 * 3600 * 1000;
      return {
        status: temporary ? 'warn' : 'pass',
        detail:
          `Valid ${t.type} token for "${t.application}", ${expires}` +
          (temporary ? ' — temporary token, use a System User token for anything long-lived' : ''),
        data: {
          type: t.type,
          application: t.application,
          expires_at: t.expires_at,
          scopes: t.scopes,
        },
      };
    }),

    run('phone_number', 'Phone number', async () => {
      const p = await client.getPhoneNumber();
      return {
        status: 'pass',
        detail: `${p.display_phone_number} — "${p.verified_name}" (quality: ${p.quality_rating ?? 'n/a'})`,
        data: p,
      };
    }),

    run('business_account', 'WhatsApp Business Account', async () => {
      const w = await client.getBusinessAccount();
      return { status: 'pass', detail: `${w.name} (${w.id})`, data: w };
    }),

    run('templates', 'Message templates', async () => {
      const list = await client.listTemplates(100);
      const hello = list.data.find((t) => t.name === 'hello_world');
      const approved = list.data.filter((t) => t.status === 'APPROVED').length;
      return {
        status: hello?.status === 'APPROVED' ? 'pass' : 'warn',
        detail:
          `${approved}/${list.data.length} approved` +
          (hello ? `, hello_world is ${hello.status}` : ', hello_world not found'),
        data: list.data,
      };
    }),

    run('webhook_subscription', 'App subscribed to WABA webhooks', async () => {
      const subs = await client.getSubscribedApps();
      const apps = subs.data.map((s) => s.whatsapp_business_api_data).filter(Boolean);
      const ours = opts.appId ? apps.find((a) => a?.id === opts.appId) : undefined;
      if (apps.length === 0) {
        return {
          status: 'fail',
          detail: 'No app is subscribed — run `npm run waba:subscribe` to receive webhooks',
        };
      }
      if (opts.appId && !ours) {
        return {
          status: 'warn',
          detail: `Subscribed apps: ${apps.map((a) => a?.name).join(', ')} — this app (${opts.appId}) is not among them; run \`npm run waba:subscribe\``,
          data: apps,
        };
      }
      return {
        status: 'pass',
        detail: `Subscribed: ${apps.map((a) => a?.name).join(', ')}`,
        data: apps,
      };
    }),
  ]);

  return {
    ok: checks.every((c) => c.status !== 'fail'),
    graphApiVersion: client.graphApiVersion,
    phoneNumberId: client.phoneNumberId,
    businessAccountId: client.businessAccountId,
    checkedAt: new Date().toISOString(),
    checks,
  };
}
