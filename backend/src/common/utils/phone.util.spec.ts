import { isLikelyValidPhoneNumber, normalizePhoneNumber } from './phone.util';

describe('phone.util', () => {
  it.each([
    ['+91 98765-43210', '919876543210'],
    ['919876543210', '919876543210'],
    ['+1 (555) 010-9999', '15550109999'],
  ])('normalizes %s -> %s', (input, expected) => {
    expect(normalizePhoneNumber(input)).toBe(expected);
  });

  it('accepts international numbers and rejects junk', () => {
    expect(isLikelyValidPhoneNumber('+919876543210')).toBe(true);
    expect(isLikelyValidPhoneNumber('919876543210')).toBe(true);
    expect(isLikelyValidPhoneNumber('09876543210')).toBe(false);
    expect(isLikelyValidPhoneNumber('12345')).toBe(false);
    expect(isLikelyValidPhoneNumber('hello')).toBe(false);
  });
});
