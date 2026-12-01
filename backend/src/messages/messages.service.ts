import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { MessageDirection, MessageStatus, Prisma } from '@prisma/client';
import { normalizePhoneNumber } from '../common/utils/phone.util';
import { EventsService } from '../events/events.service';
import { WhatsAppApiError } from '../whatsapp/whatsapp-api.error';
import { WhatsAppCloudApiClient } from '../whatsapp/whatsapp-cloud-api.client';
import { OutboundMessagePayload, SendMessageResponse } from '../whatsapp/whatsapp.types';
import {
  SendImageMessageDto,
  SendTemplateMessageDto,
  SendTextMessageDto,
} from './dto/send-message.dto';
import { shouldApplyStatus, toMessageStatus } from './message-status.util';
import {
  ConversationView,
  MessageView,
  toConversationView,
  toMessageView,
} from './messages.mapper';
import { CreateMessageInput, MessagesRepository } from './messages.repository';

export interface SendResult {
  message: MessageView | null;
  /** Raw response from POST /{phone-number-id}/messages — shown for verification. */
  apiResponse: SendMessageResponse;
  warning?: string;
}

export interface IncomingStatus {
  wamid: string;
  status: string;
  recipientId: string;
  timestamp: Date;
  errors?: Array<{
    code?: number;
    title?: string;
    message?: string;
    error_data?: { details?: string };
  }>;
  conversation?: unknown;
  pricing?: unknown;
}

@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);

  constructor(
    private readonly whatsapp: WhatsAppCloudApiClient,
    private readonly repo: MessagesRepository,
    private readonly events: EventsService,
  ) {}

  // ── Outbound ───────────────────────────────────────────────────────────────

  sendText(dto: SendTextMessageDto): Promise<SendResult> {
    const to = normalizePhoneNumber(dto.to);
    const payload = WhatsAppCloudApiClient.buildText(to, dto.body, {
      previewUrl: dto.previewUrl,
      replyToMessageId: dto.replyToMessageId,
    });
    return this.send(to, payload, 'text', dto.body, dto.replyToMessageId);
  }

  sendTemplate(dto: SendTemplateMessageDto): Promise<SendResult> {
    const to = normalizePhoneNumber(dto.to);
    const components = dto.bodyParameters?.length
      ? [
          {
            type: 'body' as const,
            parameters: dto.bodyParameters.map((text) => ({ type: 'text' as const, text })),
          },
        ]
      : undefined;
    const payload = WhatsAppCloudApiClient.buildTemplate(
      to,
      dto.templateName,
      dto.languageCode,
      components,
    );
    const summary =
      `[template] ${dto.templateName} (${dto.languageCode})` +
      (dto.bodyParameters?.length ? ` — ${dto.bodyParameters.join(', ')}` : '');
    return this.send(to, payload, 'template', summary);
  }

  sendImage(dto: SendImageMessageDto): Promise<SendResult> {
    const to = normalizePhoneNumber(dto.to);
    const payload = WhatsAppCloudApiClient.buildImage(to, dto.imageUrl, dto.caption);
    return this.send(to, payload, 'image', `[image] ${dto.caption ?? dto.imageUrl}`);
  }

  /**
   * Calls the Cloud API, then persists the outbound message. If the API
   * rejects the request we still store the attempt (status FAILED, with Meta's
   * error code) so it is visible in the dashboard, and re-throw so the caller
   * gets the real error.
   */
  private async send(
    to: string,
    payload: OutboundMessagePayload,
    type: string,
    body: string,
    contextWamid?: string,
  ): Promise<SendResult> {
    const base: Omit<CreateMessageInput, 'wamid' | 'status' | 'waId'> = {
      direction: MessageDirection.OUTBOUND,
      type,
      body,
      payload: payload as unknown as Prisma.InputJsonValue,
      timestamp: new Date(),
      contextWamid: contextWamid ?? null,
    };

    let apiResponse: SendMessageResponse;
    try {
      apiResponse = await this.whatsapp.sendMessage(payload);
    } catch (err) {
      if (err instanceof WhatsAppApiError) {
        await this.safely(async () => {
          const failed = await this.repo.createMessage({
            ...base,
            waId: to,
            wamid: null,
            status: MessageStatus.FAILED,
            errorCode: err.code ?? null,
            errorTitle: err.message,
            errorDetails: err.details ?? null,
          });
          if (failed) this.events.emit('message.created', toMessageView(failed, failed.contact));
        });
      }
      throw err;
    }

    const wamid = apiResponse.messages?.[0]?.id ?? null;
    const waId = apiResponse.contacts?.[0]?.wa_id ?? to;
    this.logger.log(`Message accepted by Cloud API: ${wamid} -> ${waId}`);

    // The message is already on its way at this point, so a database problem
    // must not turn a successful send into an error response.
    try {
      const saved = await this.repo.createMessage({
        ...base,
        waId,
        wamid,
        status: MessageStatus.QUEUED,
      });
      if (!saved) return { message: null, apiResponse };

      // A status webhook may have arrived before this row existed — apply it now.
      const finalMessage = wamid ? await this.applyStoredStatuses(saved.id, wamid) : null;
      const view = toMessageView(finalMessage ?? saved, saved.contact);
      this.events.emit('message.created', view);
      return { message: view, apiResponse };
    } catch (err) {
      this.logger.error(`Message ${wamid} sent but could not be stored: ${(err as Error).message}`);
      return {
        message: null,
        apiResponse,
        warning: 'Message was sent but could not be saved to the database (check DATABASE_URL).',
      };
    }
  }

  private async applyStoredStatuses(messageId: string, wamid: string) {
    const events = await this.repo.listStatusEvents(wamid);
    let updated = null;
    for (const event of events) {
      updated = await this.applyStatusToMessage(
        wamid,
        {
          wamid,
          status: event.status,
          recipientId: event.recipientId,
          timestamp: event.timestamp,
          errors: (event.errors as IncomingStatus['errors']) ?? undefined,
        },
        false,
      );
    }
    return updated ?? (await this.repo.findById(messageId));
  }

  // ── Inbound (called by the webhook) ────────────────────────────────────────

  async recordInbound(
    input: Omit<CreateMessageInput, 'direction' | 'status'>,
  ): Promise<MessageView | null> {
    const saved = await this.repo.createMessage({
      ...input,
      direction: MessageDirection.INBOUND,
      status: MessageStatus.RECEIVED,
    });
    if (!saved) {
      this.logger.debug(`Duplicate inbound message ignored: ${input.wamid}`);
      return null;
    }
    const view = toMessageView(saved, saved.contact);
    this.events.emit('message.created', view);
    return view;
  }

  /** Handles one entry of `statuses[]` from a webhook. */
  async recordStatus(status: IncomingStatus): Promise<void> {
    const isNew = await this.repo.recordStatusEvent({
      wamid: status.wamid,
      status: status.status,
      recipientId: status.recipientId,
      timestamp: status.timestamp,
      errors: status.errors as Prisma.InputJsonValue | undefined,
      conversation: status.conversation as Prisma.InputJsonValue | undefined,
      pricing: status.pricing as Prisma.InputJsonValue | undefined,
    });
    if (!isNew) return; // duplicate webhook delivery
    await this.applyStatusToMessage(status.wamid, status, true);
  }

  private async applyStatusToMessage(wamid: string, status: IncomingStatus, emit: boolean) {
    const next = toMessageStatus(status.status);
    if (!next) return null;
    const message = await this.repo.findByWamid(wamid);
    if (!message) return null; // stored in status events; applied once the message row exists
    if (!shouldApplyStatus(message.status, next)) return message;

    const firstError = status.errors?.[0];
    const updated = await this.repo.updateStatus(
      message.id,
      next,
      status.timestamp,
      firstError
        ? {
            code: firstError.code,
            title: firstError.title ?? firstError.message,
            details: firstError.error_data?.details,
          }
        : undefined,
    );
    if (emit) this.events.emit('message.updated', toMessageView(updated, updated.contact));
    return updated;
  }

  // ── Queries ────────────────────────────────────────────────────────────────

  async listConversations(): Promise<ConversationView[]> {
    const contacts = await this.repo.listConversations();
    const now = new Date();
    return contacts.map((c) => toConversationView(c, now));
  }

  async listMessages(waId: string, limit: number, before?: string): Promise<MessageView[]> {
    const contact = await this.repo.findContactByWaId(normalizePhoneNumber(waId));
    if (!contact) throw new NotFoundException(`No conversation with ${waId}`);
    const messages = await this.repo.listMessages(
      contact.id,
      limit,
      before ? new Date(before) : undefined,
    );
    return messages.map((m) => toMessageView(m, contact));
  }

  async getMessage(id: string) {
    const message = await this.repo.findById(id);
    if (!message) throw new NotFoundException(`Message ${id} not found`);
    const statusHistory = message.wamid ? await this.repo.listStatusEvents(message.wamid) : [];
    return {
      ...toMessageView(message, message.contact),
      payload: message.payload,
      statusHistory: statusHistory.map((s) => ({
        status: s.status,
        timestamp: s.timestamp.toISOString(),
        errors: s.errors,
        conversation: s.conversation,
        pricing: s.pricing,
      })),
    };
  }

  private async safely(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.logger.error(`Failed to persist message: ${(err as Error).message}`);
    }
  }
}
