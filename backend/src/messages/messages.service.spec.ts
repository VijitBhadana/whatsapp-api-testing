import { MessageDirection, MessageStatus } from '@prisma/client';
import { EventsService } from '../events/events.service';
import { WhatsAppApiError } from '../whatsapp/whatsapp-api.error';
import { WhatsAppCloudApiClient } from '../whatsapp/whatsapp-cloud-api.client';
import { MessagesRepository } from './messages.repository';
import { MessagesService } from './messages.service';

const contact = {
  id: 'c1',
  waId: '919876543210',
  profileName: null,
  lastInboundAt: null,
  lastMessageAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function message(overrides: Record<string, unknown> = {}) {
  return {
    id: 'm1',
    wamid: 'wamid.OUT',
    contactId: 'c1',
    contact,
    direction: MessageDirection.OUTBOUND,
    type: 'template',
    body: '[template] hello_world (en_US)',
    payload: {},
    status: MessageStatus.QUEUED,
    errorCode: null,
    errorTitle: null,
    errorDetails: null,
    contextWamid: null,
    timestamp: new Date(),
    statusUpdatedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function setup() {
  const whatsapp = { sendMessage: jest.fn() };
  const repo = {
    createMessage: jest.fn().mockResolvedValue(message()),
    listStatusEvents: jest.fn().mockResolvedValue([]),
    findById: jest.fn().mockResolvedValue(message()),
    findByWamid: jest.fn().mockResolvedValue(message()),
    recordStatusEvent: jest.fn().mockResolvedValue(true),
    updateStatus: jest
      .fn()
      .mockImplementation((_id, status) => Promise.resolve(message({ status }))),
  };
  const events = new EventsService();
  const emitted: string[] = [];
  events.stream$.subscribe((e) => emitted.push(e.type));
  const service = new MessagesService(
    whatsapp as unknown as WhatsAppCloudApiClient,
    repo as unknown as MessagesRepository,
    events,
  );
  return { service, whatsapp, repo, emitted };
}

describe('MessagesService', () => {
  it('sends a template, stores it as QUEUED and returns the API response', async () => {
    const { service, whatsapp, repo, emitted } = setup();
    const apiResponse = {
      messaging_product: 'whatsapp',
      contacts: [{ input: '+91 98765 43210', wa_id: '919876543210' }],
      messages: [{ id: 'wamid.OUT' }],
    };
    whatsapp.sendMessage.mockResolvedValue(apiResponse);

    const result = await service.sendTemplate({
      to: '+91 98765 43210',
      templateName: 'hello_world',
      languageCode: 'en_US',
    });

    expect(whatsapp.sendMessage.mock.calls[0][0]).toMatchObject({
      to: '919876543210',
      type: 'template',
    });
    expect(repo.createMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        wamid: 'wamid.OUT',
        waId: '919876543210',
        status: MessageStatus.QUEUED,
      }),
    );
    expect(result.apiResponse).toBe(apiResponse);
    expect(result.message?.wamid).toBe('wamid.OUT');
    expect(emitted).toContain('message.created');
  });

  it('stores a FAILED attempt and rethrows when the Cloud API rejects the send', async () => {
    const { service, whatsapp, repo } = setup();
    const error = new WhatsAppApiError(400, {
      error: { message: 'Re-engagement message', code: 131047 },
    });
    whatsapp.sendMessage.mockRejectedValue(error);

    await expect(service.sendText({ to: '919876543210', body: 'hi' })).rejects.toBe(error);
    expect(repo.createMessage).toHaveBeenCalledWith(
      expect.objectContaining({ wamid: null, status: MessageStatus.FAILED, errorCode: 131047 }),
    );
  });

  it('still returns success if the message was sent but the DB write fails', async () => {
    const { service, whatsapp, repo } = setup();
    whatsapp.sendMessage.mockResolvedValue({ contacts: [], messages: [{ id: 'wamid.X' }] });
    repo.createMessage.mockRejectedValue(new Error('db down'));
    const result = await service.sendText({ to: '919876543210', body: 'hi' });
    expect(result.message).toBeNull();
    expect(result.warning).toMatch(/could not be saved/);
  });

  it('applies a newer status and emits message.updated', async () => {
    const { service, repo, emitted } = setup();
    await service.recordStatus({
      wamid: 'wamid.OUT',
      status: 'delivered',
      recipientId: '919876543210',
      timestamp: new Date(),
    });
    expect(repo.updateStatus).toHaveBeenCalledWith(
      'm1',
      MessageStatus.DELIVERED,
      expect.any(Date),
      undefined,
    );
    expect(emitted).toContain('message.updated');
  });

  it('ignores duplicate status deliveries', async () => {
    const { service, repo } = setup();
    repo.recordStatusEvent.mockResolvedValue(false);
    await service.recordStatus({
      wamid: 'wamid.OUT',
      status: 'read',
      recipientId: '91',
      timestamp: new Date(),
    });
    expect(repo.updateStatus).not.toHaveBeenCalled();
  });

  it('keeps a status that arrives before the message row exists', async () => {
    const { service, repo } = setup();
    repo.findByWamid.mockResolvedValue(null);
    await service.recordStatus({
      wamid: 'wamid.EARLY',
      status: 'sent',
      recipientId: '91',
      timestamp: new Date(),
    });
    expect(repo.recordStatusEvent).toHaveBeenCalled();
    expect(repo.updateStatus).not.toHaveBeenCalled();
  });
});
