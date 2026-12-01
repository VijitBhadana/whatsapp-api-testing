# Screenshots / video checklist

Put the screenshots in this folder. Use the suggested file names so the evidence is easy to follow. Blur or crop any **access tokens, app secrets, API keys, or private phone numbers** before you commit.

| # | File name | What to capture |
|---|---|---|
| 1 | `01-meta-api-setup.png` | Meta app → WhatsApp → API Setup: the test number, Phone number ID and WABA ID (token hidden) |
| 2 | `02-meta-webhook-config.png` | WhatsApp → Configuration: the verified callback URL and the subscribed `messages` field |
| 3 | `03-verify-setup-cli.png` | Terminal output of `npm run verify:send`, with every check green and a `wamid` returned |
| 4 | `04-dashboard-setup-checks.png` | Dashboard → Setup & Send with every check green |
| 5 | `05-send-template-delivery.png` | After sending `hello_world`: the API response plus the timeline at *Read* |
| 6 | `06-phone-received.png` | The phone showing the template and the automatic reply |
| 7 | `07-inbox-live.png` | Inbox with your reply, blue ticks and the 24-hour window badge |
| 8 | `08-webhook-log.png` | Webhook log with an expanded inbound `messages` payload |
| 9 | `09-bruno-tests.png` | Bruno runner with the passing tests in both folders |
| 10 | `10-swagger.png` | Swagger UI at `/docs` |
| 11 | `11-jest-tests.png` | Output of `npm test` (all passing) |

**Short video (2–3 min), suggested flow:**
1. Run `npm run verify:setup`.
2. Show the dashboard checks.
3. Send `hello_world` and watch the ticks progress.
4. Reply from the phone and show it arriving live, followed by the automatic reply.
5. Open the webhook log.
