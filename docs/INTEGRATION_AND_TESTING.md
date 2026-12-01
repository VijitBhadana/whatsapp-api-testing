# Integration and testing process

This is a short summary. Full setup instructions are in the [README](../README.md).

## What was built

- **Official API only.** All WhatsApp traffic goes to Meta's Graph API, `https://graph.facebook.com/v24.0`. The client is [`WhatsAppCloudApiClient`](../backend/src/whatsapp/whatsapp-cloud-api.client.ts). It is a small typed wrapper around `fetch`, with no third-party WhatsApp SDK.
- **Backend (NestJS).** It sends template, text and image messages and receives webhooks. It verifies every webhook with the verify-token handshake and the `X-Hub-Signature-256` HMAC. It records the delivery lifecycle in PostgreSQL (Supabase) and pushes live updates over Server-Sent Events.
- **Frontend (Next.js).** A dashboard to verify the setup, send messages with delivery tracking, use a live inbox, and read the raw webhook log. The browser talks only to a Next.js server-side proxy, which holds the backend API key.

## How the WABA was set up

1. Created a Meta Developer app with the WhatsApp use case. This connected a test WhatsApp Business Account and a test phone number to the app.
2. Collected the Phone number ID, the WABA ID, an access token, and the App ID and App secret. All are stored as environment variables, never in code.
3. Added my own number as a verified test recipient.
4. Exposed the local backend with `cloudflared`. Set the callback URL to `…/api/webhook` with a verify token, and subscribed to the `messages` field.
5. Confirmed the app is subscribed to the WABA's webhooks (`POST /{WABA_ID}/subscribed_apps`).

## How it was verified

| Step | Tool | Evidence |
|---|---|---|
| Credentials, phone number, WABA, templates and webhook subscription are valid | `npm run verify:setup`, the dashboard's *WABA setup verification* card, and the Bruno folder *1 - Meta Graph API (direct)* | All checks pass |
| Webhook handshake works | Meta's *Verify and save*, plus Bruno *3 Webhook verification handshake* | Meta accepts the callback URL |
| Send a message through the official API | Dashboard *Send a test message*, Bruno *4 Send hello_world template*, Swagger UI | HTTP 200 with a `wamid`. The message arrives on the phone |
| Confirm delivery | `statuses` webhooks: sent → delivered → read | Delivery-tracking timeline in the dashboard. `statusHistory` in `GET /api/messages/:id` |
| Receive an incoming message through the webhook | Reply from the phone | Message appears live in the Inbox. Blue ticks. The automatic reply arrives. The raw payload is in the Webhook log |
| Security and logic | Jest + Supertest (`npm test`) | 49 tests: signature enforcement (forged, tampered, missing), handshake, parsing, idempotency, status ordering, 24-hour window, error mapping |

Before the real credentials were added, I ran the full stack against a local PostgreSQL. I sent HMAC-signed simulated Meta webhooks and checked the following:
- A correctly signed delivery is stored, shown in the inbox and pushed live through the proxy.
- A duplicate delivery is ignored.
- A forged signature is rejected with `403`.
- A failed Graph API call (invalid token) is stored with Meta's error code and a hint.
