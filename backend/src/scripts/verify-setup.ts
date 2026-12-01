/**
 * End-to-end verification of the WhatsApp Cloud API setup from the terminal.
 *
 *   npm run verify:setup          # read-only checks against the Graph API
 *   npm run verify:send           # + sends the hello_world template to WHATSAPP_TEST_RECIPIENT
 */
import { normalizePhoneNumber } from '../common/utils/phone.util';
import { runSetupChecks } from '../whatsapp/setup-checks';
import { WhatsAppApiError } from '../whatsapp/whatsapp-api.error';
import { c, clientFromEnv } from './script-env';

const ICON = { pass: c.green('✔'), warn: c.yellow('!'), fail: c.red('✖'), skip: c.dim('–') };

async function main() {
  const client = clientFromEnv();
  const shouldSend = process.argv.includes('--send');

  console.log(c.bold('\nWhatsApp Cloud API — setup verification'));
  console.log(
    c.dim(
      `Graph API ${client.graphApiVersion} · phone_number_id ${client.phoneNumberId} · waba_id ${client.businessAccountId}\n`,
    ),
  );

  const report = await runSetupChecks(client, {
    appId: process.env.META_APP_ID || undefined,
    canDebugToken: !!(process.env.META_APP_ID && process.env.META_APP_SECRET),
  });
  for (const check of report.checks) {
    console.log(`${ICON[check.status]} ${c.bold(check.label.padEnd(34))} ${check.detail}`);
  }

  let sendOk = true;
  if (shouldSend) {
    const recipient = process.env.WHATSAPP_TEST_RECIPIENT;
    console.log('');
    if (!recipient) {
      console.log(
        `${ICON.fail} Set WHATSAPP_TEST_RECIPIENT in backend/.env to send a test message`,
      );
      sendOk = false;
    } else {
      const to = normalizePhoneNumber(recipient);
      try {
        const res = await client.sendTemplate(to, 'hello_world', 'en_US');
        console.log(`${ICON.pass} ${c.bold('Sent hello_world template'.padEnd(34))} to ${to}`);
        console.log(c.dim('  API response: ' + JSON.stringify(res)));
        console.log(
          c.dim(
            '  Delivery/read confirmation arrives as a `statuses` webhook — see the dashboard.',
          ),
        );
      } catch (err) {
        sendOk = false;
        const e = err as WhatsAppApiError;
        console.log(`${ICON.fail} ${c.bold('Send hello_world template'.padEnd(34))} ${e.message}`);
        if (e.hint) console.log(c.yellow(`  Hint: ${e.hint}`));
      }
    }
  }

  const ok = report.ok && sendOk;
  console.log('\n' + (ok ? c.green('Setup looks good ✔') : c.red('Setup has problems ✖')) + '\n');
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(c.red(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
