// Format international E.164 (aligné sur la validation de l'API).
const E164 = /^\+[1-9]\d{7,14}$/;

export function isValidPhone(value: string): boolean {
  return E164.test(value.replace(/\s/g, ''));
}
