# WhatsApp Cloud API Integration (WABA)

This project integrates Meta's official **WhatsApp Business Platform (Cloud API)**. It has two parts:

- A **NestJS** backend that sends messages and receives webhooks. It also verifies the webhook signature and tracks whether each message was delivered and read.
- A **Next.js** dashboard to check the setup, send test messages, use a live inbox, and inspect raw webhook data.

> Only the official API is used: `https://graph.facebook.com/{version}/...` with a WhatsApp Business Account (WABA).
> The project uses no unofficial libraries, no WhatsApp Web automation, no QR-code sessions and no reverse-engineered APIs.

---

## Contents

1. [Architecture](#1-architecture)
2. [Open-source tools used](#2-open-source-tools-used)
3. [Project structure](#3-project-structure)
4. [Meta setup (Developer app, WABA, phone number, credentials)](#4-meta-setup)
5. [Database setup (Supabase PostgreSQL)](#5-database-setup-supabase-postgresql)
6. [Configure and run locally](#6-configure-and-run-locally)
7. [Expose the webhook and connect it to Meta](#7-expose-the-webhook-and-connect-it-to-meta)
8. [Verification and testing](#8-verification-and-testing)
9. [API reference](#9-api-reference)
10. [WhatsApp platform rules handled](#10-whatsapp-platform-rules-handled)
11. [Security practices](#11-security-practices)
12. [Troubleshooting](#12-troubleshooting)
13. [Integration and testing process](#13-integration-and-testing-process)

---

## 1. Architecture

```mermaid
flowchart LR
    subgraph Browser
      UI[Next.js dashboard]
    end
    subgraph "Next.js server"
      PX["/api/backend/* proxy<br/>(adds x-api-key)"]
    end
    subgraph "NestJS backend :4000"
      MSG[Messages module]
      WH[Webhook module<br/>verify token + HMAC]
      EV[SSE events]
      CL[WhatsAppCloudApiClient]
      DB[(PostgreSQL<br/>Supabase)]
    end
    META[(Meta Graph API<br/>graph.facebook.com)]
    PHONE[WhatsApp user]

    UI -->|fetch / EventSource| PX --> MSG & EV
    MSG --> CL -->|POST /PHONE_ID/messages| META --> PHONE
    PHONE -->|reply| META -->|POST /api/webhook<br/>X-Hub-Signature-256| WH
    WH --> DB
    MSG --> DB
    WH --> EV -->|live updates| UI
```

**Sending a message**
1. The dashboard calls `POST /api/messages/template`.
2. NestJS validates the request and calls `POST https://graph.facebook.com/v24.0/{PHONE_NUMBER_ID}/messages`.
3. Meta responds with a `wamid`. The backend stores the message as `QUEUED`.
4. Meta then sends `statuses` webhooks (`sent` → `delivered` → `read`). The message status is updated and pushed to the dashboard live.

**Receiving a message**
1. A user writes to the business number.
2. Meta sends `POST /api/webhook` with an `X-Hub-Signature-256` header.
3. The backend checks the HMAC against the App Secret and immediately replies `200 EVENT_RECEIVED`.
4. Processing then continues in the background:
   - stores the contact and message (duplicates are skipped by `wamid`)
   - marks the message as read (blue ticks)
   - optionally sends an automatic reply (quoting the user's message) inside the 24-hour window

## 2. Open-source tools used

| Tool | License | What it is used for |
|---|---|---|
| **[NestJS](https://nestjs.com)** | MIT | Backend framework: modules, dependency injection, guards, validation pipes, SSE |
| **[Next.js](https://nextjs.org)** + React | MIT | Dashboard UI and the server-side API proxy |
| **[Prisma ORM](https://www.prisma.io)** | Apache-2.0 | Type-safe PostgreSQL access and migrations |
| **[PostgreSQL](https://www.postgresql.org)** (hosted on [Supabase](https://supabase.com)) | PostgreSQL / Apache-2.0 | Stores contacts, messages, status events and the webhook audit log |
| **[Swagger UI / OpenAPI](https://swagger.io/tools/swagger-ui/)** via `@nestjs/swagger` | Apache-2.0 | Interactive API docs at `/docs`, used to try every endpoint |
| **[Bruno](https://www.usebruno.com)** | MIT | Open-source API client. The collection in [`bruno/`](bruno) calls the Graph API directly and through the backend, with automated assertions |
| **[cloudflared](https://github.com/cloudflare/cloudflared)** | Apache-2.0 | Public HTTPS tunnel so Meta can reach the local webhook |
| **[Jest](https://jestjs.io)** + **[Supertest](https://github.com/ladjs/supertest)** | MIT | Unit tests and HTTP end-to-end tests (webhook handshake and signature enforcement) |
| class-validator, helmet, @nestjs/throttler, Tailwind CSS | MIT | Input validation, security headers, rate limiting, styling |

The **main verification tools** are:
- **Bruno**: request collection with test assertions
- **Swagger UI**: interactive API docs
- **`npm run verify:setup`**: a CLI built on the same Graph API client that checks every part of the WABA setup

## 3. Project structure

```
.
├── backend/                         NestJS API (port 4000)
│   ├── prisma/
│   │   ├── schema.prisma            contacts, messages, message_status_events, webhook_events
│   │   └── migrations/              SQL migration (includes Supabase RLS hardening)
│   ├── src/
│   │   ├── main.ts                  bootstrap: rawBody, helmet, CORS, validation, Swagger
│   │   ├── app.module.ts            global guards (API key, rate limit) + exception filter
│   │   ├── config/                  env validation (fail fast) + typed config
│   │   ├── whatsapp/                Graph API client, error mapping, setup checks
│   │   ├── messages/                send endpoints, conversations, status lifecycle, repository
│   │   ├── webhook/                 GET handshake, POST receiver, HMAC guard, payload parser
│   │   ├── events/                  Server-Sent Events stream for live updates
│   │   ├── health/                  /health and /health/whatsapp (live setup verification)
│   │   ├── common/                  guards, decorators, filters, crypto/phone utilities
│   │   └── scripts/                 verify-setup.ts, subscribe-waba.ts (CLI)
│   └── test/                        e2e tests (supertest)
├── frontend/                        Next.js dashboard (port 3000)
│   └── src/
│       ├── app/                     pages: / (Setup & Send), /inbox, /webhooks
│       │   └── api/backend/[...path]/route.ts   server-side proxy (keeps API key secret)
│       ├── components/              dashboard, inbox, webhooks, shared UI
│       ├── lib/                     typed API client, types, formatting
│       └── proxy.ts                 optional HTTP Basic auth for the dashboard
├── bruno/                           Bruno API collection (open-source API client)
└── docker-compose.yml               optional local PostgreSQL (alternative to Supabase)
```

## 4. Meta setup

You need a Facebook account and a [Meta for Developers](https://developers.facebook.com) account.

### 4.1 Create the Meta Developer app and the WABA
1. Go to **developers.facebook.com → My Apps → Create app**.
2. For the use case, choose **"Connect with customers through WhatsApp"**. On older dashboards, choose **Other → Business**.
3. Select or create a **Business portfolio**, then finish creating the app.
4. In the app dashboard, open **WhatsApp → API Setup** (also called "Quickstart → Start using the API"). Meta automatically creates:
   - a **test WhatsApp Business Account (WABA)**, connected to the app
   - a **test business phone number**, which can message up to 5 verified recipients for free

### 4.2 Collect the credentials

Each value below goes in `backend/.env`.

| Value | Where to find it | `.env` variable |
|---|---|---|
| Temporary access token | WhatsApp → API Setup → **Generate access token** (valid ~24 h) | `WHATSAPP_ACCESS_TOKEN` |
| Phone number ID | WhatsApp → API Setup → under the "From" number | `WHATSAPP_PHONE_NUMBER_ID` |
| WhatsApp Business Account ID | WhatsApp → API Setup | `WHATSAPP_BUSINESS_ACCOUNT_ID` |
| App ID | App settings → Basic | `META_APP_ID` |
| App secret | App settings → Basic → App secret → Show | `META_APP_SECRET` |
| Verify token | Any random string you choose | `WHATSAPP_WEBHOOK_VERIFY_TOKEN` |

### 4.3 Add the test recipient
In **WhatsApp → API Setup**:
1. Open the **"To"** field and choose **Manage phone number list**.
2. Add your own WhatsApp number.
3. Enter the code you receive on WhatsApp.

The test number can only message numbers on this list. Otherwise the API returns error `131030`.

### 4.4 (Recommended) Create a permanent token
The temporary token expires after about 24 hours. To create a long-lived token:
1. Go to **business.facebook.com → Settings → Users → System users → Add**. Choose the Admin role.
2. Click **Assign assets**. Give the system user:
   - the **App**, with full control
   - the **WhatsApp account**, with full control
3. Click **Generate token**:
   - select the app
   - set expiration to **Never**
   - select the permissions `whatsapp_business_messaging` and `whatsapp_business_management`
4. Put this token in `WHATSAPP_ACCESS_TOKEN`.

## 5. Database setup (Supabase PostgreSQL)

The database is needed for three things:
- **Delivery confirmations** arrive later, as separate webhooks, and must be matched to the message that was sent.
- **Inbound messages** must be stored so the inbox can display them.
- **The 24-hour customer-service window** is computed from the time of the user's last message.

Steps:
1. Create a project at [supabase.com](https://supabase.com). For a nearby region, pick e.g. **Mumbai**. Save the **database password**.
2. Click **Connect** (top bar), open the **ORMs** tab and choose **Prisma**. Copy the two URLs into `backend/.env`:
   - `DATABASE_URL`: the **Transaction pooler** URL (port **6543**, ends with `?pgbouncer=true`)
   - `DIRECT_URL`: the **Session pooler** URL (port **5432**), used for migrations
3. Create the tables:
   ```bash
   cd backend && npm run prisma:migrate
   ```
   The migration also turns on **Row Level Security** for all four tables. This blocks access through Supabase's public Data API. The backend connects directly as the table owner, so it is not affected.

> **Alternative without Supabase:** run `docker compose up -d` and use `postgresql://whatsapp:whatsapp@localhost:54329/whatsapp` for both URLs.

## 6. Configure and run locally

Requirements: **Node.js ≥ 20.9** and npm.

1. Install all dependencies:
   ```bash
   npm run install:all
   ```
2. Copy the env templates:
   ```bash
   cp backend/.env.example backend/.env           # fill in the Meta + Supabase values
   cp frontend/.env.example frontend/.env.local   # BACKEND_API_KEY must equal API_KEY in backend/.env
   ```
3. Create the tables, then start both apps:
   ```bash
   npm run db:migrate
   npm run dev        # backend on :4000, dashboard on :3000
   ```

When everything is running:
- Dashboard: <http://localhost:3000>
- Swagger UI: <http://localhost:4000/docs>. Click **Authorize** and paste your `API_KEY`.

The backend **refuses to start** if a required variable is missing or malformed. The error message names the variable.

## 7. Expose the webhook and connect it to Meta

Meta can only call a public **HTTPS** URL, so the local backend needs a tunnel.

1. Start a tunnel to the backend:
   ```bash
   # install once:  winget install --id Cloudflare.cloudflared   (macOS: brew install cloudflared)
   npm run tunnel      # = cloudflared tunnel --url http://localhost:4000
   ```
   Copy the printed `https://<random>.trycloudflare.com` URL.
2. In the Meta app, open **WhatsApp → Configuration → Webhook → Edit**:
   - **Callback URL:** `https://<random>.trycloudflare.com/api/webhook`
   - **Verify token:** the value of `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
   - Click **Verify and save**. Meta calls `GET /api/webhook`, and the backend echoes `hub.challenge` back.
3. Under **Webhook fields → Manage**, **subscribe to `messages`**.
4. Make sure the app is subscribed to the WABA:
   ```bash
   npm run waba:subscribe
   ```
   This calls `POST /{WABA_ID}/subscribed_apps`. It is usually already done for the test WABA, but it is required for a real WABA.

> The quick-tunnel URL changes each time `cloudflared` restarts. When it changes, update the callback URL in Meta.

## 8. Verification and testing

### 8.1 CLI: verify the whole setup against the live Graph API
```bash
npm run verify:setup     # token validity/expiry/scopes, phone number, WABA, templates, webhook subscription
npm run verify:send      # same checks + sends hello_world to WHATSAPP_TEST_RECIPIENT
```

### 8.2 Dashboard: an end-to-end demonstration
1. On **Setup & Send**, every check should be green.
2. Send the **hello_world template** to your number. The panel shows:
   - the raw Cloud API response (with the `wamid`)
   - a **delivery-tracking** timeline that moves through *Accepted → Sent → Delivered → Read* as webhooks arrive
3. **Reply from your phone.** The message appears in **Inbox** in real time. It gets blue ticks (marked as read) and an automatic reply arrives on your phone.
4. Your reply opens the **24-hour window**. You can now send free-form text from the Inbox.
5. **Webhook log** shows every signature-verified payload exactly as Meta sent it.

### 8.3 Bruno collection
1. Open the [Bruno](https://www.usebruno.com) app and choose **Open Collection**. Select the `bruno/` folder.
2. Select the `local` environment and fill in its variables. Secret variables (`accessToken`, `apiKey`, `recipient`) are stored only on your machine.
3. Run:
   - **"1 - Meta Graph API (direct)"**: proves the credentials work against Meta with no backend involved
   - **"2 - Backend API"**: tests the integration

   Each request has automated assertions.

### 8.4 Automated tests
```bash
npm test     # backend unit tests + HTTP e2e tests
```
The tests cover:
- webhook signature verification: valid, forged, tampered and missing signatures
- the verification handshake
- payload parsing for every message type
- the order of status updates (out-of-order webhooks, failures)
- skipping duplicate webhook deliveries
- 24-hour window calculation
- Graph API request and error mapping
- the send flow: success, Meta rejection, and a database outage after a successful send

## 9. API reference

Base URL: `http://localhost:4000/api`. Every route except the webhook and `GET /health` requires the header `x-api-key: <API_KEY>`. The full interactive spec is at `/docs`.

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness + database status (public) |
| GET | `/health/whatsapp` | Live setup verification against the Graph API |
| POST | `/messages/template` | `{ to, templateName="hello_world", languageCode="en_US", bodyParameters? }` |
| POST | `/messages/text` | `{ to, body, previewUrl?, replyToMessageId? }`. Only works inside the 24-hour window |
| POST | `/messages/image` | `{ to, imageUrl, caption? }` |
| GET | `/messages/:id` | One message, with its raw payload and full status history |
| GET | `/conversations` | Contacts, each with last message and 24-hour window state |
| GET | `/conversations/:waId/messages` | Chat history (`?limit=&before=`) |
| GET | `/webhook-events` | Raw webhook audit log |
| GET | `/events/stream` | Server-Sent Events: `message.created`, `message.updated`, `webhook.received` |
| GET | `/webhook` | Meta verification handshake (public; checks the verify token) |
| POST | `/webhook` | Meta event receiver (public; checks the HMAC signature) |

Example send response:

```json
{
  "message": { "id": "…", "wamid": "wamid.HBgM…", "status": "QUEUED", "direction": "OUTBOUND", "…": "…" },
  "apiResponse": {
    "messaging_product": "whatsapp",
    "contacts": [{ "input": "919876543210", "wa_id": "919876543210" }],
    "messages": [{ "id": "wamid.HBgM…", "message_status": "accepted" }]
  }
}
```

When Meta returns an error, the response keeps Meta's error code, details and `fbtrace_id`, and adds a hint for the fix. For example, code `131047` means the 24-hour window is closed, so you must send a template.

## 10. WhatsApp platform rules handled

| Rule | How it is handled |
|---|---|
| **Business-initiated messages must use an approved template** | `POST /messages/template`. `hello_world` is the default |
| **Free-form messages only within 24 h of the user's last message** | `lastInboundAt` is tracked per contact. The Inbox shows the window and its countdown, and only offers a template once it closes. Error `131047` is explained |
| **Test number → max 5 verified recipients** | Documented. Error `131030` gets a specific hint |
| **Webhook verification handshake** | `GET /api/webhook` echoes `hub.challenge` only when the verify token matches (constant-time comparison) |
| **Webhook payloads must be authenticated** | `X-Hub-Signature-256` HMAC-SHA256 of the **raw** body with the App Secret. Unsigned or forged requests get `403` |
| **Respond 200 quickly; Meta retries otherwise** | Acknowledged immediately and processed asynchronously |
| **Webhooks can be delivered more than once** | Unique `wamid` and `(wamid, status)` constraints make processing idempotent |
| **Status webhooks can arrive out of order** | A message's status only moves forward (a late `delivered` never overwrites `read`) |
| **A status can arrive before the send call has stored the message** | Status events are stored on their own and applied when the message row is created |
| **Mark as read** | `POST /{PHONE_ID}/messages {status:"read", message_id}` for each inbound message |
| **Phone number format** | Normalised to digits-only international format, which matches `wa_id` |

## 11. Security practices

- **No secrets in code.** All credentials come from environment variables, which are validated at startup. Only `.env.example` files with placeholders are committed, and `.env` files are git-ignored.
- **Webhook authenticity:** the HMAC signature is checked over the raw body using `crypto.timingSafeEqual`.
- **Backend API key** (`x-api-key`) protects every route that can send messages or read data. This matters because the tunnel URL is public.
- **The API key never reaches the browser.** Only the Next.js server-side proxy holds it, and the proxy only forwards an explicit allow-list of routes.
- **Optional HTTP Basic auth** protects the dashboard when `DASHBOARD_PASSWORD` is set.
- **Input validation:** class-validator with `whitelist` and `forbidNonWhitelisted`, plus checks on phone number and template name formats.
- **Rate limiting** (`@nestjs/throttler`). Send endpoints are limited to 20 requests per minute.
- **Helmet security headers** and a strict CORS origin list.
- **Supabase Row Level Security** is enabled on every table.
- **Tokens are never logged.** Graph API errors are logged with their code and `fbtrace_id` only.

## 12. Troubleshooting

| Symptom | Fix |
|---|---|
| `190` *Error validating access token* | The temporary token expired. Generate a new one, or use a System User token (§4.4) |
| `131030` *Recipient not in allowed list* | Add and verify the number under API Setup → "To" → Manage phone number list |
| `131047` *Re-engagement message* | More than 24 h since the user last wrote. Send a template, or ask them to message you first |
| `132001` *Template does not exist* | Check the template name and language (`hello_world` / `en_US`) |
| Meta says *"The callback URL or verify token couldn't be validated"* | Check that the backend and tunnel are running, the URL ends with `/api/webhook`, and the token matches `WHATSAPP_WEBHOOK_VERIFY_TOKEN` |
| Sent message stays at **Accepted** | Status webhooks are not arriving. Check that the `messages` field is subscribed, the tunnel URL is current, and `npm run waba:subscribe` has been run |
| Webhooks arrive but are rejected with `403` | `META_APP_SECRET` is wrong. It must be the secret of the same app that owns the webhook |
| The **Test** button in Meta's webhook settings does not show up in the Inbox | Expected. Meta's sample payload uses a dummy `phone_number_id`, so it appears only in the **Webhook log**. Send a real message instead |
| No webhooks at all, even for real messages | In some accounts, apps in *Development* mode only receive limited webhooks. Switch the app to **Live** (App settings → Basic → add a privacy policy URL, then toggle Live) |
| `Can't reach database server` | Check `DATABASE_URL`/`DIRECT_URL` (pooler URLs, correct password). `/api/health` shows `database: down` |

## 13. Integration and testing process

### What was built
- **Official API only.** All WhatsApp traffic goes to Meta's Graph API, `https://graph.facebook.com/v24.0`. The client is [`WhatsAppCloudApiClient`](backend/src/whatsapp/whatsapp-cloud-api.client.ts). It is a small typed wrapper around `fetch`, with no third-party WhatsApp SDK.
- **Backend (NestJS).** It sends template, text and image messages and receives webhooks. It verifies every webhook with the verify-token handshake and the `X-Hub-Signature-256` HMAC. It records the delivery lifecycle in PostgreSQL (Supabase) and pushes live updates over Server-Sent Events.
- **Frontend (Next.js).** A dashboard to verify the setup, send messages with delivery tracking, use a live inbox, and read the raw webhook log. The browser talks only to a Next.js server-side proxy, which holds the backend API key.

### How the WABA was set up
1. Created a Meta Developer app with the WhatsApp use case. This connected a test WhatsApp Business Account and a test phone number to the app.
2. Collected the Phone number ID, the WABA ID, an access token, and the App ID and App secret. All are stored as environment variables, never in code.
3. Added my own number as a verified test recipient.
4. Exposed the local backend with `cloudflared`. Set the callback URL to `…/api/webhook` with a verify token, and subscribed to the `messages` field.
5. Confirmed the app is subscribed to the WABA's webhooks (`POST /{WABA_ID}/subscribed_apps`).

### How it was verified

| Step | Tool | Evidence |
|---|---|---|
| Credentials, phone number, WABA, templates and webhook subscription are valid | `npm run verify:setup`, the dashboard's *WABA setup verification* card, and the Bruno folder *1 - Meta Graph API (direct)* | All checks pass |
| Webhook handshake works | Meta's *Verify and save*, plus Bruno *3 Webhook verification handshake* | Meta accepts the callback URL |
| Send a message through the official API | Dashboard *Send a test message*, Bruno *4 Send hello_world template*, Swagger UI | HTTP 200 with a `wamid` |
| Confirm delivery | `statuses` webhooks: sent → delivered → read | Delivery-tracking timeline in the dashboard. `statusHistory` in `GET /api/messages/:id` |
| Receive an incoming message through the webhook | Reply from the phone | Message appears live in the Inbox. Blue ticks. The automatic reply arrives. The raw payload is in the Webhook log |
| Security and logic | Jest + Supertest (`npm test`) | 49 tests: signature enforcement (forged, tampered, missing), handshake, parsing, idempotency, status ordering, 24-hour window, error mapping |

Before the real credentials were added, I ran the full stack against a local PostgreSQL. I sent HMAC-signed simulated Meta webhooks and checked the following:
- A correctly signed delivery is stored, shown in the inbox and pushed live through the proxy.
- A duplicate delivery is ignored.
- A forged signature is rejected with `403`.
- A failed Graph API call (invalid token) is stored with Meta's error code and a hint.
