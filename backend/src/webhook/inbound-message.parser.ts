import { InboundMessage } from './webhook.types';

/** Converts the unix-seconds string used by WhatsApp into a Date. */
export function fromUnixSeconds(ts: string | undefined): Date {
  const seconds = Number(ts);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : new Date();
}

/**
 * Produces a readable one-line summary of any inbound message type so the
 * dashboard can display it. The full raw object is stored separately.
 */
export function summarizeInboundMessage(msg: InboundMessage): string {
  switch (msg.type) {
    case 'text':
      return msg.text?.body ?? '';
    case 'image':
      return `[image]${msg.image?.caption ? ' ' + msg.image.caption : ''}`;
    case 'video':
      return `[video]${msg.video?.caption ? ' ' + msg.video.caption : ''}`;
    case 'audio':
      return msg.audio?.voice ? '[voice note]' : '[audio]';
    case 'document':
      return `[document] ${msg.document?.filename ?? msg.document?.caption ?? ''}`.trim();
    case 'sticker':
      return '[sticker]';
    case 'location': {
      const l = msg.location;
      if (!l) return '[location]';
      const label = [l.name, l.address].filter(Boolean).join(', ');
      return `[location] ${label ? label + ' ' : ''}(${l.latitude}, ${l.longitude})`;
    }
    case 'contacts':
      return `[contact] ${
        msg.contacts
          ?.map((c) => c.name?.formatted_name)
          .filter(Boolean)
          .join(', ') ?? ''
      }`.trim();
    case 'button':
      return msg.button?.text ?? '[button]';
    case 'interactive':
      return (
        msg.interactive?.button_reply?.title ??
        msg.interactive?.list_reply?.title ??
        '[interactive]'
      );
    case 'reaction':
      return msg.reaction?.emoji ? `[reaction] ${msg.reaction.emoji}` : '[reaction removed]';
    case 'system':
      return `[system] ${msg.system?.body ?? ''}`.trim();
    case 'unsupported':
    case 'unknown':
      return `[unsupported] ${msg.errors?.[0]?.title ?? ''}`.trim();
    default:
      return `[${msg.type}]`;
  }
}

/** Text we can meaningfully echo back in the demo auto-reply. */
export function extractReplyableText(msg: InboundMessage): string | null {
  if (msg.type === 'text') return msg.text?.body ?? null;
  if (msg.type === 'button') return msg.button?.text ?? null;
  if (msg.type === 'interactive') {
    return msg.interactive?.button_reply?.title ?? msg.interactive?.list_reply?.title ?? null;
  }
  return null;
}
