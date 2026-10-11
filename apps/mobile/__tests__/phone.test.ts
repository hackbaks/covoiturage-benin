import { isValidPhone } from '../src/lib/phone';

describe('isValidPhone', () => {
  it('accepte un numéro international', () => {
    expect(isValidPhone('+229 01 97 00 00 00')).toBe(true);
  });
  it('refuse un numéro sans indicatif', () => {
    expect(isValidPhone('0197000000')).toBe(false);
  });
});
