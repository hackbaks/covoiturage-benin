import { isValidTwilioSignature, smsKeyword, twilioSignature } from './twilio-signature';

describe('signature Twilio', () => {
  // Valeur calculée indépendamment avec openssl (HMAC-SHA1 de l'adresse suivie des paramètres triés, nom puis valeur, en base64) :
  //   printf '%s' 'https://mycompany.com/myapp.php?foo=1&bar=2CallSidCA1234567890ABCDECaller+12349013030Digits1234From+12349013030To+18005551212' | openssl dgst -sha1 -hmac 12345 -binary | base64
  const token = '12345';
  const url = 'https://mycompany.com/myapp.php?foo=1&bar=2';
  const params = { CallSid: 'CA1234567890ABCDE', Caller: '+12349013030', Digits: '1234', From: '+12349013030', To: '+18005551212' };

  it('reproduit la valeur calculée par openssl', () => {
    expect(twilioSignature(token, url, params)).toBe('0/KCTR6DLpKmkAf8muzZqo1nDgQ=');
  });
  it('accepte la bonne signature, refuse une signature fausse, absente, un paramètre modifié ou une autre adresse', () => {
    const good = twilioSignature(token, url, params);
    expect(isValidTwilioSignature(token, url, params, good)).toBe(true);
    expect(isValidTwilioSignature(token, url, params, 'AAAA')).toBe(false);
    expect(isValidTwilioSignature(token, url, params, undefined)).toBe(false);
    expect(isValidTwilioSignature(token, url, { ...params, Digits: '9999' }, good)).toBe(false);
    expect(isValidTwilioSignature(token, 'https://autre.test/x', params, good)).toBe(false);
    expect(isValidTwilioSignature('autre-jeton', url, params, good)).toBe(false);
  });
});

describe('smsKeyword', () => {
  it('reconnaît STOP, START et AIDE sans tenir compte de la casse, et rien d’autre', () => {
    for (const w of ['stop', ' STOP ', 'Arrêt', 'unsubscribe']) expect(smsKeyword(w)).toBe('stop');
    for (const w of ['start', 'Oui']) expect(smsKeyword(w)).toBe('start');
    expect(smsKeyword('aide')).toBe('help');
    for (const w of ['stop svp merci', 'bonjour', '', undefined]) expect(smsKeyword(w)).toBeNull();
  });
});
