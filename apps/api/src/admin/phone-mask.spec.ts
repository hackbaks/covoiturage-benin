import { maskPhoneForStaff } from './phone-mask';

describe('maskPhoneForStaff', () => {
  it('garde l’indicatif et les deux derniers chiffres', () => {
    expect(maskPhoneForStaff('+22997123456')).toBe('+229 •• •• •• 56');
  });
  it('masque entièrement un numéro trop court et tolère l’absence de numéro', () => {
    expect(maskPhoneForStaff('1234')).toBe('••••');
    expect(maskPhoneForStaff(null)).toBe('');
  });
  it('ne contient jamais les chiffres du milieu', () => {
    expect(maskPhoneForStaff('+22997123456')).not.toContain('1234');
  });
});
