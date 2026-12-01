import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { safeEqual } from '../common/utils/crypto.util';
import { AppConfig } from '../config/configuration';
import { EventsService } from '../events/events.service';
import { MessagesRepository } from '../messages/messages.repository';
import { MessagesService } from '../messages/messages.service';
import { WhatsAppCloudApiClient } from '../whatsapp/whatsapp-cloud-api.client';
import {
  extractReplyableText,
  fromUnixSeconds,
  summarizeInboundMessage,
} from './inbound-message.parser';
import { InboundMessage, MessagesChangeValue, WebhookPayload } from './webhook.types';

const NO_AUTO_REPLY_TYPES = new Set(['reaction', 'system', 'unsupported', 'unknown', 'ephemeral']);

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);
  private readonly wa: AppConfig['whatsapp'];

  constructor(
    config: ConfigService<AppConfig, true>,
    private readonly messages: MessagesService,
    private readonly repo: MessagesRepository,
    private readonly whatsapp: WhatsAppCloudApiClient,
    private readonly events: EventsService,
  ) {
    this.wa = config.get('whatsapp', { infer: true });
  }

  /**
   * Webhook verification handshake (GET). Meta calls the callback URL with
   * hub.mode=subscribe, hub.verify_token=<our token>, hub.challenge=<random>
   * and expects the challenge echoed back with HTTP 200.
   */
  verifySubscription(mode?: string, token?: string, challenge?: string): string {
    if (
      mode === 'subscribe' &&
      token &&
      challenge &&
      safeEqual(token, this.wa.webhookVerifyToken)
    ) {
      this.logger.log('Webhook verified by Meta');
      return challenge;
    }
    this.logger.warn('Webhook verification failed (mode or verify token mismatch)');
    throw new ForbiddenException('Webhook verification failed');
  }

  /**
   * Processes a signature-verified webhook delivery. Never throws: errors are
   * logged and stored on the WebhookEvent row so the delivery can be inspected.
   */
  async process(payload: WebhookPayload): Promise<void> {
    const field = payload.entry?.[0]?.changes?.[0]?.field ?? null;
    let eventId: string | null = null;

    try {
      const event = await this.repo.createWebhookEvent(
        payload.object ?? 'unknown',
        field,
        payload as unknown as Prisma.InputJsonValue,
      );
      eventId = event.id;
    } catch (err) {
      this.logger.error(`Could not store webhook event: ${(err as Error).message}`);
    }

    this.events.emit('webhook.received', {
      id: eventId,
      object: payload.object,
      field,
      payload,
      receivedAt: new Date().toISOString(),
    });

    try {
      if (payload.object !== 'whatsapp_business_account') {
        this.logger.warn(`Ignoring webhook for object "${payload.object}"`);
      } else {
        for (const entry of payload.entry ?? []) {
          for (const change of entry.changes ?? []) {
            if (change.field === 'messages') {
              await this.handleMessagesChange(change.value);
            } else {
              this.logger.log(`Received "${change.field}" webhook (not handled, logged only)`);
            }
          }
        }
      }
      if (eventId) await this.repo.markWebhookEventProcessed(eventId);
    } catch (err) {
      const message = (err as Error).message;
      this.logger.error(`Webhook processing failed: ${message}`, (err as Error).stack);
      if (eventId)
        await this.repo.markWebhookEventProcessed(eventId, message).catch(() => undefined);
    }
  }

  private async handleMessagesChange(value: MessagesChangeValue): Promise<void> {
    const phoneNumberId = value.metadata?.phone_number_id;
    if (phoneNumberId !== this.wa.phoneNumberId) {
      this.logger.warn(
        `Webhook for phone_number_id ${phoneNumberId} does not match configured ${this.wa.phoneNumberId}; skipped`,
      );
      return;
    }

    const names = new Map((value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));

    for (const message of value.messages ?? []) {
      await this.handleInboundMessage(message, names.get(message.from));
    }

    for (const status of value.statuses ?? []) {
      this.logger.log(`Status ${status.status} for ${status.id}`);
      await this.messages.recordStatus({
        wamid: status.id,
        status: status.status,
        recipientId: status.recipient_id,
        timestamp: fromUnixSeconds(status.timestamp),
        errors: status.errors,
        conversation: status.conversation,
        pricing: status.pricing,
      });
    }

    for (const error of value.errors ?? []) {
      this.logger.error(
        `WhatsApp reported error ${error.code}: ${error.title} ${error.error_data?.details ?? ''}`,
      );
    }
  }

  private async handleInboundMessage(msg: InboundMessage, profileName?: string): Promise<void> {
    this.logger.log(`Inbound ${msg.type} message ${msg.id} from ${msg.from}`);

    const saved = await this.messages.recordInbound({
      waId: msg.from,
      profileName,
      wamid: msg.id,
      type: msg.type,
      body: summarizeInboundMessage(msg),
      payload: msg as unknown as Prisma.InputJsonValue,
      timestamp: fromUnixSeconds(msg.timestamp),
      contextWamid: msg.context?.id ?? null,
    });
    if (!saved) return; // duplicate delivery — already handled

    if (this.wa.markInboundAsRead) {
      await this.whatsapp
        .markAsRead(msg.id)
        .catch((err: Error) => this.logger.warn(`markAsRead failed: ${err.message}`));
    }

    if (this.wa.autoReplyEnabled && !NO_AUTO_REPLY_TYPES.has(msg.type)) {
      const text = extractReplyableText(msg);
      const received = text ? `"${text.slice(0, 500)}"` : `your ${msg.type} message`;
      const greeting = profileName ? `Hi ${profileName}! ` : '';
      await this.messages
        .sendText({
          to: msg.from,
          body:
            `${greeting}✅ We received ${received}.\n\n` +
            '_This is an automated reply from the WhatsApp Cloud API integration (NestJS + Meta Graph API)._',
          replyToMessageId: msg.id,
        })
        .catch((err: Error) => this.logger.warn(`Auto-reply failed: ${err.message}`));
    }
  }
}
