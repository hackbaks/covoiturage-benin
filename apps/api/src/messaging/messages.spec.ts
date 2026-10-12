import { isChatOpen, maskPhoneNumbers, normalizeBody, PREDEFINED_KEYS } from './messages';

describe('maskPhoneNumbers', () => {
  it.each([
    'Appelle-moi au +229 01 97 00 00 00 stp',
    'mon numéro : 0197000000',
    'whatsapp 01.97.00.00.00',
    'tel 229-0197-0000',
  ])('masque : %s', (text) => {
    const out = maskPhoneNumbers(text);
    expect(out).toContain('••••');
    expect(out).not.toMatch(/\d{4}/);
  });

  it.each(['Je suis là dans 5 minutes', 'Plaque AB 1234 RB, Toyota grise', 'Rendez-vous à 07h30 devant le marché', 'Il y a 3 places pour 1500 FCFA'])(
    'laisse intact : %s',
    (text) => {
      expect(maskPhoneNumbers(text)).toBe(text);
    },
  );
});

describe('normalizeBody', () => {
  it('compacte les espaces et masque les numéros', () => {
    expect(normalizeBody('  salut   0197000000  ')).toBe('salut ••••••••');
  });
});

describe('isChatOpen', () => {
  const now = new Date('2026-10-13T12:00:00Z');
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

  it('est ouverte pour une demande en attente ou acceptée', () => {
    expect(isChatOpen({ status: 'PENDING', completedAt: null }, { status: 'SCHEDULED' }, now)).toBe(true);
    expect(isChatOpen({ status: 'ACCEPTED', completedAt: null }, { status: 'IN_PROGRESS' }, now)).toBe(true);
  });
  it('est fermée pour une réservation refusée, expirée ou annulée', () => {
    for (const status of ['REJECTED', 'EXPIRED', 'CANCELLED']) {
      expect(isChatOpen({ status, completedAt: null }, { status: 'SCHEDULED' }, now)).toBe(false);
    }
  });
  it('reste ouverte 24 h après la fin du trajet, puis se ferme', () => {
    expect(isChatOpen({ status: 'ACCEPTED', completedAt: hoursAgo(23) }, { status: 'COMPLETED' }, now)).toBe(true);
    expect(isChatOpen({ status: 'ACCEPTED', completedAt: hoursAgo(25) }, { status: 'COMPLETED' }, now)).toBe(false);
  });
  it('est fermée pour un passager absent (trajet terminé sans fin de trajet pour lui)', () => {
    expect(isChatOpen({ status: 'ACCEPTED', completedAt: null }, { status: 'COMPLETED' }, now)).toBe(false);
  });
});

describe('PREDEFINED_KEYS', () => {
  it('contient les messages demandés par le cahier des charges', () => {
    expect(PREDEFINED_KEYS).toEqual(expect.arrayContaining(['ARRIVED', 'WHERE', 'LATE_5']));
  });
});
