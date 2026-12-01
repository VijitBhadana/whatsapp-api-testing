import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventsService } from '../events/events.service';
import { MessagesRepository } from '../messages/messages.repository';
import { MessagesService } from '../messages/messages.service';
import { WhatsAppCloudApiClient } from '../whatsapp/whatsapp-cloud-api.client';
import { WebhookService } from './webhook.service';
import { WebhookPayload } from './webhook.types';

const PHONE_ID = '1234567890';

function setup(overrides: Partial<{ autoReplyEnabled: boolean; markInboundAsRead: boolean }> = {}) {
  const config = {
    get: jest.fn().mockReturnValue({
      phoneNumberId: PHONE_ID,
      webhookVerifyToken: 'my-verify-token',
      markInboundAsRead: true,
      autoReplyEnabled: true,
      ...overrides,
    }),
  } as unknown as ConfigService<any, true>;
  const messages = {
    recordInbound: jest.fn().mockResolvedValue({ id: 'm1' }),
    recordStatus: jest.fn().mockResolvedValue(undefined),
    sendText: jest.fn().mockResolvedValue({}),
  };
  const repo = {
    createWebhookEvent: jest.fn().mockResolvedValue({ id: 'evt1' }),
    markWebhookEventProcessed: jest.fn().mockResolvedValue({}),
  };
  const whatsapp = { markAsRead: jest.fn().mockResolvedValue({ success: true }) };
  const events = new EventsService();
  const service = new WebhookService(
    config,
    messages as unknown as MessagesService,
    repo as unknown as MessagesRepository,
    whatsapp as unknown as WhatsAppCloudApiClient,
    events,
  );
  return { service, messages, repo, whatsapp, events };
}

function payload(value: Record<string, unknown>, phoneId = PHONE_ID): WebhookPayload {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA_ID',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { display_phone_number: '15550000000', phone_number_id: phoneId },
              ...value,
            },
          },
        ],
      },
    ],
  };
}

describe('WebhookService', () => {
  describe('verifySubscription', () => {
    it('echoes the challenge for a matching verify token', () => {
      const { service } = setup();
      expect(service.verifySubscription('subscribe', 'my-verify-token', '12345')).toBe('12345');
    });

    it('rejects a wrong token or mode', () => {
      const { service } = setup();
      expect(() => service.verifySubscription('subscribe', 'nope', '1')).toThrow(
        ForbiddenException,
      );
      expect(() => service.verifySubscription('unsubscribe', 'my-verify-token', '1')).toThrow(
        ForbiddenException,
      );
    });
  });

  it('stores an inbound text, marks it read and auto-replies', async () => {
    const { service, messages, whatsapp, repo } = setup();
    await service.process(
      payload({
        contacts: [{ wa_id: '919876543210', profile: { name: 'Vijit' } }],
        messages: [
          {
            from: '919876543210',
            id: 'wamid.IN1',
            timestamp: '1764500000',
            type: 'text',
            text: { body: 'Hello' },
          },
        ],
      }),
    );

    expect(messages.recordInbound).toHaveBeenCalledWith(
      expect.objectContaining({
        waId: '919876543210',
        profileName: 'Vijit',
        wamid: 'wamid.IN1',
        type: 'text',
        body: 'Hello',
      }),
    );
    expect(whatsapp.markAsRead).toHaveBeenCalledWith('wamid.IN1');
    expect(messages.sendText).toHaveBeenCalledWith(
      expect.objectContaining({ to: '919876543210', replyToMessageId: 'wamid.IN1' }),
    );
    expect(repo.markWebhookEventProcessed).toHaveBeenCalledWith('evt1');
  });

  it('does not reply again to a duplicate delivery', async () => {
    const { service, messages, whatsapp } = setup();
    messages.recordInbound.mockResolvedValue(null);
    await service.process(
      payload({
        messages: [
          { from: '91', id: 'wamid.DUP', timestamp: '1', type: 'text', text: { body: 'x' } },
        ],
      }),
    );
    expect(whatsapp.markAsRead).not.toHaveBeenCalled();
    expect(messages.sendText).not.toHaveBeenCalled();
  });

  it('respects disabled auto-reply', async () => {
    const { service, messages } = setup({ autoReplyEnabled: false });
    await service.process(
      payload({
        messages: [
          { from: '91', id: 'wamid.A', timestamp: '1', type: 'text', text: { body: 'x' } },
        ],
      }),
    );
    expect(messages.sendText).not.toHaveBeenCalled();
  });

  it('records delivery statuses', async () => {
    const { service, messages } = setup();
    await service.process(
      payload({
        statuses: [
          {
            id: 'wamid.OUT1',
            status: 'delivered',
            timestamp: '1764500000',
            recipient_id: '919876543210',
          },
        ],
      }),
    );
    expect(messages.recordStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        wamid: 'wamid.OUT1',
        status: 'delivered',
        recipientId: '919876543210',
      }),
    );
  });

  it('ignores events for another phone number id', async () => {
    const { service, messages } = setup();
    await service.process(
      payload(
        {
          messages: [
            { from: '91', id: 'wamid.B', timestamp: '1', type: 'text', text: { body: 'x' } },
          ],
        },
        '999',
      ),
    );
    expect(messages.recordInbound).not.toHaveBeenCalled();
  });

  it('records processing errors on the webhook event instead of throwing', async () => {
    const { service, messages, repo } = setup();
    messages.recordInbound.mockRejectedValue(new Error('db down'));
    await expect(
      service.process(
        payload({
          messages: [
            { from: '91', id: 'wamid.C', timestamp: '1', type: 'text', text: { body: 'x' } },
          ],
        }),
      ),
    ).resolves.toBeUndefined();
    expect(repo.markWebhookEventProcessed).toHaveBeenCalledWith('evt1', 'db down');
  });
});
