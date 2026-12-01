/**
 * Subscribes the Meta app (owner of WHATSAPP_ACCESS_TOKEN) to the WABA's
 * webhooks: POST /{waba-id}/subscribed_apps. Without this subscription the
 * webhook URL never receives `messages` events for a real WABA.
 *
 *   npm run waba:subscribe
 */
import { WhatsAppApiError } from '../whatsapp/whatsapp-api.error';
import { c, clientFromEnv } from './script-env';

async function main() {
  const client = clientFromEnv();
  try {
    const result = await client.subscribeAppToWaba();
    console.log(c.green(`✔ subscribed_apps: ${JSON.stringify(result)}`));
    const subs = await client.getSubscribedApps();
    console.log('Apps now subscribed to this WABA:');
    for (const s of subs.data) {
      console.log(
        `  • ${s.whatsapp_business_api_data?.name} (${s.whatsapp_business_api_data?.id})`,
      );
    }
  } catch (err) {
    const e = err as WhatsAppApiError;
    console.error(c.red(`✖ ${e.message}`));
    if (e.hint) console.error(c.yellow(`  Hint: ${e.hint}`));
    process.exit(1);
  }
}

void main();
