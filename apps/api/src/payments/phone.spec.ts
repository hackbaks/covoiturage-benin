import { isValidPaymentPhone, maskPhone } from './phone';

describe('maskPhone', () => {
  it('ne garde que les 4 derniers chiffres', () => {
    expect(maskPhone('+22997001234')).toBe('*******1234');
    expect(maskPhone('97 00 12 34')).toBe('****1234');
  });
  it('ne révèle rien d’un numéro trop court', () => {
    expect(maskPhone('123')).toBe('123');
    expect(maskPhone('')).toBe('');
  });
  it('ne contient jamais le numéro complet', () => {
    expect(maskPhone('+22997001234')).not.toContain('2299700');
  });
});

describe('isValidPaymentPhone', () => {
  it('accepte les formats courants du Bénin', () => {
    expect(isValidPaymentPhone('+22997001234')).toBe(true);
    expect(isValidPaymentPhone('0197001234')).toBe(true);
    expect(isValidPaymentPhone('97 00 12 34')).toBe(true);
  });
  it('refuse les valeurs incohérentes', () => {
    expect(isValidPaymentPhone('abc')).toBe(false);
    expect(isValidPaymentPhone('1234')).toBe(false);
    expect(isValidPaymentPhone('+229 97 00 12 34 56 78 90 12')).toBe(false);
  });
});
