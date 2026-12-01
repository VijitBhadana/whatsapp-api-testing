import { MessageStatus } from '@prisma/client';
import { serviceWindowExpiresAt, shouldApplyStatus, toMessageStatus } from './message-status.util';

describe('message-status.util', () => {
  it('maps webhook statuses', () => {
    expect(toMessageStatus('sent')).toBe(MessageStatus.SENT);
    expect(toMessageStatus('delivered')).toBe(MessageStatus.DELIVERED);
    expect(toMessageStatus('read')).toBe(MessageStatus.READ);
    expect(toMessageStatus('failed')).toBe(MessageStatus.FAILED);
    expect(toMessageStatus('deleted')).toBeNull();
  });

  it('only moves forward (out-of-order webhooks)', () => {
    expect(shouldApplyStatus(MessageStatus.QUEUED, MessageStatus.SENT)).toBe(true);
    expect(shouldApplyStatus(MessageStatus.SENT, MessageStatus.DELIVERED)).toBe(true);
    expect(shouldApplyStatus(MessageStatus.DELIVERED, MessageStatus.READ)).toBe(true);
    expect(shouldApplyStatus(MessageStatus.READ, MessageStatus.DELIVERED)).toBe(false);
    expect(shouldApplyStatus(MessageStatus.DELIVERED, MessageStatus.SENT)).toBe(false);
    expect(shouldApplyStatus(MessageStatus.READ, MessageStatus.READ)).toBe(false);
  });

  it('applies failures unless already delivered', () => {
    expect(shouldApplyStatus(MessageStatus.QUEUED, MessageStatus.FAILED)).toBe(true);
    expect(shouldApplyStatus(MessageStatus.SENT, MessageStatus.FAILED)).toBe(true);
    expect(shouldApplyStatus(MessageStatus.DELIVERED, MessageStatus.FAILED)).toBe(false);
    expect(shouldApplyStatus(MessageStatus.FAILED, MessageStatus.SENT)).toBe(false);
    expect(shouldApplyStatus(MessageStatus.FAILED, MessageStatus.DELIVERED)).toBe(true);
  });

  it('computes the 24h customer service window', () => {
    const last = new Date('2026-01-01T10:00:00Z');
    expect(serviceWindowExpiresAt(last)?.toISOString()).toBe('2026-01-02T10:00:00.000Z');
    expect(serviceWindowExpiresAt(null)).toBeNull();
  });
});
