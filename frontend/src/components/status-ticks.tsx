import type { MessageStatus } from '@/lib/types';

const LABEL: Record<MessageStatus, string> = {
  QUEUED: 'Accepted by API — waiting for "sent" webhook',
  SENT: 'Sent (webhook: sent)',
  DELIVERED: 'Delivered to the phone (webhook: delivered)',
  READ: 'Read by the recipient (webhook: read)',
  FAILED: 'Failed',
  RECEIVED: 'Received',
};

/** WhatsApp-style delivery indicator driven by `statuses` webhooks. */
export function StatusTicks({ status }: { status: MessageStatus }) {
  const title = LABEL[status];
  if (status === 'RECEIVED') return null;

  if (status === 'QUEUED') {
    return (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-faint" aria-label={title} role="img">
        <title>{title}</title>
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (status === 'FAILED') {
    return (
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-red-600" aria-label={title} role="img">
        <title>{title}</title>
        <circle cx="8" cy="8" r="7" fill="currentColor" />
        <path d="M8 4.5v4.5M8 11.2v.3" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  const double = status === 'DELIVERED' || status === 'READ';
  const color = status === 'READ' ? 'text-sky-500' : 'text-faint';
  return (
    <svg viewBox="0 0 20 12" className={`h-3 w-5 ${color}`} aria-label={title} role="img">
      <title>{title}</title>
      <path d="M1.5 6.5l3.2 3.2L11 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      {double && (
        <path d="M8 9.7L14.5 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

export const STATUS_TONE: Record<MessageStatus, 'green' | 'yellow' | 'red' | 'gray' | 'blue'> = {
  QUEUED: 'gray',
  SENT: 'gray',
  DELIVERED: 'green',
  READ: 'blue',
  FAILED: 'red',
  RECEIVED: 'green',
};
