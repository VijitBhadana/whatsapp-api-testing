import { computeWebhookSignature, isValidWebhookSignature, safeEqual } from './crypto.util';

describe('crypto.util', () => {
  const secret = 'test-app-secret';
  const body = Buffer.from('{"object":"whatsapp_business_account","entry":[]}');

  it('safeEqual compares strings', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('accepts a correct X-Hub-Signature-256', () => {
    const signature = computeWebhookSignature(body, secret);
    expect(signature).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(isValidWebhookSignature(body, signature, secret)).toBe(true);
  });

  it('rejects a signature made with another secret', () => {
    const signature = computeWebhookSignature(body, 'wrong-secret');
    expect(isValidWebhookSignature(body, signature, secret)).toBe(false);
  });

  it('rejects a tampered body', () => {
    const signature = computeWebhookSignature(body, secret);
    const tampered = Buffer.from(body.toString().replace('[]', '[{}]'));
    expect(isValidWebhookSignature(tampered, signature, secret)).toBe(false);
  });

  it('rejects missing body, header or wrong prefix', () => {
    const signature = computeWebhookSignature(body, secret);
    expect(isValidWebhookSignature(undefined, signature, secret)).toBe(false);
    expect(isValidWebhookSignature(body, undefined, secret)).toBe(false);
    expect(isValidWebhookSignature(body, signature.replace('sha256=', 'sha1='), secret)).toBe(
      false,
    );
  });
});
