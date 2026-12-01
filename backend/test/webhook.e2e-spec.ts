import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ApiKeyGuard } from '../src/common/guards/api-key.guard';
import { computeWebhookSignature } from '../src/common/utils/crypto.util';
import { WebhookSignatureGuard } from '../src/webhook/webhook-signature.guard';
import { WebhookController } from '../src/webhook/webhook.controller';
import { WebhookService } from '../src/webhook/webhook.service';

/**
 * HTTP-level tests of the webhook endpoint: verification handshake and
 * X-Hub-Signature-256 enforcement, exactly as Meta calls them.
 */
describe('Webhook endpoint (e2e)', () => {
  const APP_SECRET = 'e2e-app-secret';
  const VERIFY_TOKEN = 'e2e-verify-token';
  let app: INestApplication;
  const processMock = jest.fn().mockResolvedValue(undefined);

  beforeAll(async () => {
    const values: Record<string, string> = {
      'meta.appSecret': APP_SECRET,
      'app.apiKey': 'e2e-api-key-123456',
    };
    const config = { get: (key: string) => values[key] };

    const moduleRef = await Test.createTestingModule({
      controllers: [WebhookController],
      providers: [
        WebhookSignatureGuard,
        Reflector,
        { provide: ConfigService, useValue: config },
        { provide: APP_GUARD, useClass: ApiKeyGuard },
        {
          provide: WebhookService,
          useValue: {
            process: processMock,
            verifySubscription: (mode: string, token: string, challenge: string) => {
              if (mode === 'subscribe' && token === VERIFY_TOKEN) return challenge;
              const { ForbiddenException } = jest.requireActual('@nestjs/common');
              throw new ForbiddenException();
            },
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => processMock.mockClear());

  it('GET /api/webhook echoes hub.challenge for the right verify token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/webhook')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': VERIFY_TOKEN,
        'hub.challenge': '987654',
      })
      .expect(200);
    expect(res.text).toBe('987654');
  });

  it('GET /api/webhook returns 403 for a wrong verify token', async () => {
    await request(app.getHttpServer())
      .get('/api/webhook')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong', 'hub.challenge': '1' })
      .expect(403);
  });

  const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });

  it('POST /api/webhook accepts a correctly signed payload (no API key needed)', async () => {
    await request(app.getHttpServer())
      .post('/api/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', computeWebhookSignature(body, APP_SECRET))
      .send(body)
      .expect(200)
      .expect('EVENT_RECEIVED');
    expect(processMock).toHaveBeenCalledWith({ object: 'whatsapp_business_account', entry: [] });
  });

  it('POST /api/webhook rejects a missing signature', async () => {
    await request(app.getHttpServer())
      .post('/api/webhook')
      .set('Content-Type', 'application/json')
      .send(body)
      .expect(403);
    expect(processMock).not.toHaveBeenCalled();
  });

  it('POST /api/webhook rejects a forged signature', async () => {
    await request(app.getHttpServer())
      .post('/api/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', computeWebhookSignature(body, 'attacker-secret'))
      .send(body)
      .expect(403);
    expect(processMock).not.toHaveBeenCalled();
  });
});
