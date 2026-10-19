import { hashCode, hashEmail, isEmailConfirmed } from './email-confirmation';

describe('confirmation de l’adresse e-mail', () => {
  it('ne considère confirmée que l’adresse exacte (casse et espaces ignorés)', () => {
    const row = { emailHash: hashEmail('alice@example.bj'), verifiedAt: new Date() };
    expect(isEmailConfirmed(row, ' Alice@Example.bj ')).toBe(true);
    expect(isEmailConfirmed(row, 'autre@example.bj')).toBe(false);
    expect(isEmailConfirmed({ ...row, verifiedAt: null }, 'alice@example.bj')).toBe(false);
    expect(isEmailConfirmed(null, 'alice@example.bj')).toBe(false);
    expect(isEmailConfirmed(row, null)).toBe(false);
  });

  it('lie le code à l’utilisateur', () => {
    expect(hashCode('u1', '123456')).not.toBe(hashCode('u2', '123456'));
  });
});
