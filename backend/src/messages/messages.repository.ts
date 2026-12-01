import { Injectable } from '@nestjs/common';
import { Contact, Message, MessageDirection, MessageStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateMessageInput {
  waId: string;
  profileName?: string;
  wamid: string | null;
  direction: MessageDirection;
  type: string;
  body: string | null;
  payload: Prisma.InputJsonValue;
  status: MessageStatus;
  timestamp: Date;
  contextWamid?: string | null;
  errorCode?: number | null;
  errorTitle?: string | null;
  errorDetails?: string | null;
}

export interface StatusEventInput {
  wamid: string;
  status: string;
  recipientId: string;
  timestamp: Date;
  errors?: Prisma.InputJsonValue;
  conversation?: Prisma.InputJsonValue;
  pricing?: Prisma.InputJsonValue;
}

export type MessageWithContact = Message & { contact: Contact };

/** All database access for contacts, messages and status events. */
@Injectable()
export class MessagesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsertContact(waId: string, profileName?: string, inboundAt?: Date): Promise<Contact> {
    const now = new Date();
    return this.prisma.contact.upsert({
      where: { waId },
      create: {
        waId,
        profileName,
        lastInboundAt: inboundAt,
        lastMessageAt: inboundAt ?? now,
      },
      update: {
        ...(profileName ? { profileName } : {}),
        ...(inboundAt ? { lastInboundAt: inboundAt } : {}),
        lastMessageAt: inboundAt ?? now,
      },
    });
  }

  /**
   * Inserts a message. Returns `null` if a message with the same wamid already
   * exists — webhooks can be delivered more than once, this makes processing
   * idempotent.
   */
  async createMessage(input: CreateMessageInput): Promise<MessageWithContact | null> {
    const inboundAt = input.direction === MessageDirection.INBOUND ? input.timestamp : undefined;
    const contact = await this.upsertContact(input.waId, input.profileName, inboundAt);
    try {
      return await this.prisma.message.create({
        data: {
          wamid: input.wamid,
          contactId: contact.id,
          direction: input.direction,
          type: input.type,
          body: input.body,
          payload: input.payload,
          status: input.status,
          timestamp: input.timestamp,
          contextWamid: input.contextWamid ?? null,
          errorCode: input.errorCode ?? null,
          errorTitle: input.errorTitle ?? null,
          errorDetails: input.errorDetails ?? null,
        },
        include: { contact: true },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return null; // duplicate wamid
      }
      throw err;
    }
  }

  findByWamid(wamid: string): Promise<MessageWithContact | null> {
    return this.prisma.message.findUnique({ where: { wamid }, include: { contact: true } });
  }

  findById(id: string): Promise<MessageWithContact | null> {
    return this.prisma.message.findUnique({ where: { id }, include: { contact: true } });
  }

  updateStatus(
    id: string,
    status: MessageStatus,
    at: Date,
    error?: { code?: number; title?: string; details?: string },
  ): Promise<MessageWithContact> {
    return this.prisma.message.update({
      where: { id },
      data: {
        status,
        statusUpdatedAt: at,
        ...(error
          ? {
              errorCode: error.code ?? null,
              errorTitle: error.title ?? null,
              errorDetails: error.details ?? null,
            }
          : {}),
      },
      include: { contact: true },
    });
  }

  /** Stores a status event. Returns false if it was a duplicate delivery. */
  async recordStatusEvent(input: StatusEventInput): Promise<boolean> {
    try {
      await this.prisma.messageStatusEvent.create({ data: input });
      return true;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
      throw err;
    }
  }

  listStatusEvents(wamid: string) {
    return this.prisma.messageStatusEvent.findMany({
      where: { wamid },
      orderBy: { timestamp: 'asc' },
    });
  }

  listConversations(limit = 100) {
    return this.prisma.contact.findMany({
      orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
      take: limit,
      include: {
        messages: { orderBy: { timestamp: 'desc' }, take: 1 },
        _count: {
          select: {
            messages: { where: { direction: MessageDirection.INBOUND } },
          },
        },
      },
    });
  }

  findContactByWaId(waId: string) {
    return this.prisma.contact.findUnique({ where: { waId } });
  }

  async listMessages(contactId: string, limit: number, before?: Date): Promise<Message[]> {
    const rows = await this.prisma.message.findMany({
      where: { contactId, ...(before ? { timestamp: { lt: before } } : {}) },
      orderBy: { timestamp: 'desc' },
      take: limit,
    });
    return rows.reverse(); // chronological order for chat display
  }

  // ── Webhook audit log ──────────────────────────────────────────────────────

  createWebhookEvent(object: string, field: string | null, payload: Prisma.InputJsonValue) {
    return this.prisma.webhookEvent.create({ data: { object, field, payload } });
  }

  markWebhookEventProcessed(id: string, error?: string) {
    return this.prisma.webhookEvent.update({
      where: { id },
      data: { processed: !error, processedAt: new Date(), error: error ?? null },
    });
  }

  listWebhookEvents(limit: number) {
    return this.prisma.webhookEvent.findMany({ orderBy: { receivedAt: 'desc' }, take: limit });
  }
}
