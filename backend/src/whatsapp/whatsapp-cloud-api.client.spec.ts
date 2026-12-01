import { WhatsAppApiError } from './whatsapp-api.error';
import { WhatsAppCloudApiClient } from './whatsapp-cloud-api.client';

function mockFetch(status: number, body: unknown) {
  return jest
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
}

const options = {
  graphApiVersion: 'v24.0',
  accessToken: 'EAAtest',
  phoneNumberId: '1234567890',
  businessAccountId: '9876543210',
  appId: '111',
  appSecret: 'shh',
};

describe('WhatsAppCloudApiClient', () => {
  it('sends a template to POST /{phone-number-id}/messages with bearer auth', async () => {
    const fetchImpl = mockFetch(200, {
      messaging_product: 'whatsapp',
      contacts: [{ input: '919876543210', wa_id: '919876543210' }],
      messages: [{ id: 'wamid.ABC', message_status: 'accepted' }],
    });
    const client = new WhatsAppCloudApiClient(options, fetchImpl);

    const res = await client.sendTemplate('919876543210', 'hello_world', 'en_US');

    expect(res.messages[0].id).toBe('wamid.ABC');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe('https://graph.facebook.com/v24.0/1234567890/messages');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer EAAtest');
    expect(JSON.parse(init.body)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '919876543210',
      type: 'template',
      template: { name: 'hello_world', language: { code: 'en_US' } },
    });
  });

  it('builds a quoted text reply', () => {
    expect(
      WhatsAppCloudApiClient.buildText('91999', 'hi', { replyToMessageId: 'wamid.IN' }),
    ).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '91999',
      type: 'text',
      text: { body: 'hi', preview_url: false },
      context: { message_id: 'wamid.IN' },
    });
  });

  it('marks a message as read', async () => {
    const fetchImpl = mockFetch(200, { success: true });
    const client = new WhatsAppCloudApiClient(options, fetchImpl);
    await client.markAsRead('wamid.IN');
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: 'wamid.IN',
    });
  });

  it('turns Graph API errors into WhatsAppApiError with a hint', async () => {
    const fetchImpl = mockFetch(400, {
      error: {
        message: '(#131030) Recipient phone number not in allowed list',
        type: 'OAuthException',
        code: 131030,
        error_data: { messaging_product: 'whatsapp', details: 'Recipient not in allowed list' },
        fbtrace_id: 'Atrace',
      },
    });
    const client = new WhatsAppCloudApiClient(options, fetchImpl);

    const err = await client.sendText('911', 'x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WhatsAppApiError);
    const e = err as WhatsAppApiError;
    expect(e.httpStatus).toBe(400);
    expect(e.code).toBe(131030);
    expect(e.details).toBe('Recipient not in allowed list');
    expect(e.fbtraceId).toBe('Atrace');
    expect(e.hint).toMatch(/allowed list/);
  });

  it('uses an app access token for debug_token', async () => {
    const fetchImpl = mockFetch(200, {
      data: {
        is_valid: true,
        scopes: [],
        expires_at: 0,
        app_id: '111',
        type: 'SYSTEM_USER',
        application: 'Demo',
      },
    });
    const client = new WhatsAppCloudApiClient(options, fetchImpl);
    await client.debugToken();
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toContain('/debug_token?input_token=EAAtest');
    expect(init.headers.Authorization).toBe('Bearer 111|shh');
  });

  it('reports network failures as 503', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('ENOTFOUND'));
    const client = new WhatsAppCloudApiClient(options, fetchImpl);
    await expect(client.getPhoneNumber()).rejects.toMatchObject({ httpStatus: 503 });
  });
});
