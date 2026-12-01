import { MessageStatus } from '@prisma/client';

const RANK: Record<MessageStatus, number> = {
  QUEUED: 0,
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
  FAILED: 1,
  RECEIVED: 0,
};

/** Maps a webhook `statuses[].status` value to our enum. */
export function toMessageStatus(webhookStatus: string): MessageStatus | null {
  switch (webhookStatus) {
    case 'sent':
      return MessageStatus.SENT;
    case 'delivered':
      return MessageStatus.DELIVERED;
    case 'read':
      return MessageStatus.READ;
    case 'failed':
      return MessageStatus.FAILED;
    default:
      return null;
  }
}

/**
 * Webhooks are not guaranteed to arrive in order (a `delivered` can arrive
 * after `read`). Only move a message *forward* in its lifecycle. A failure is
 * applied unless the message has already been delivered/read.
 */
export function shouldApplyStatus(current: MessageStatus, next: MessageStatus): boolean {
  if (current === next) return false;
  if (next === MessageStatus.FAILED) {
    return current !== MessageStatus.DELIVERED && current !== MessageStatus.READ;
  }
  if (current === MessageStatus.FAILED) return RANK[next] > RANK[MessageStatus.SENT];
  return RANK[next] > RANK[current];
}

export const CUSTOMER_SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Free-form messages may only be sent within 24h of the user's last message. */
export function serviceWindowExpiresAt(lastInboundAt: Date | null): Date | null {
  return lastInboundAt ? new Date(lastInboundAt.getTime() + CUSTOMER_SERVICE_WINDOW_MS) : null;
}
