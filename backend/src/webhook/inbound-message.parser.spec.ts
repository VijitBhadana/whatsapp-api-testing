import {
  extractReplyableText,
  fromUnixSeconds,
  summarizeInboundMessage,
} from './inbound-message.parser';
import { InboundMessage } from './webhook.types';

const base = { from: '919876543210', id: 'wamid.X', timestamp: '1764500000' };

describe('inbound-message.parser', () => {
  it('converts unix seconds', () => {
    expect(fromUnixSeconds('1764500000').toISOString()).toBe('2025-11-30T10:53:20.000Z');
  });

  it.each<[InboundMessage, string]>([
    [{ ...base, type: 'text', text: { body: 'Hi there' } }, 'Hi there'],
    [{ ...base, type: 'image', image: { id: '1', caption: 'cat' } }, '[image] cat'],
    [{ ...base, type: 'audio', audio: { id: '1', voice: true } }, '[voice note]'],
    [{ ...base, type: 'document', document: { id: '1', filename: 'cv.pdf' } }, '[document] cv.pdf'],
    [
      { ...base, type: 'location', location: { latitude: 28.6, longitude: 77.2, name: 'Delhi' } },
      '[location] Delhi (28.6, 77.2)',
    ],
    [
      {
        ...base,
        type: 'interactive',
        interactive: { type: 'button_reply', button_reply: { id: 'y', title: 'Yes' } },
      },
      'Yes',
    ],
    [
      { ...base, type: 'button', button: { text: 'Stop promotions', payload: 'STOP' } },
      'Stop promotions',
    ],
    [
      { ...base, type: 'reaction', reaction: { message_id: 'wamid.Y', emoji: '👍' } },
      '[reaction] 👍',
    ],
    [
      { ...base, type: 'unsupported', errors: [{ code: 131051, title: 'Message type unknown' }] },
      '[unsupported] Message type unknown',
    ],
  ])('summarizes %j', (msg, expected) => {
    expect(summarizeInboundMessage(msg)).toBe(expected);
  });

  it('extracts replyable text only for text-like messages', () => {
    expect(extractReplyableText({ ...base, type: 'text', text: { body: 'hello' } })).toBe('hello');
    expect(extractReplyableText({ ...base, type: 'image', image: { id: '1' } })).toBeNull();
  });
});
