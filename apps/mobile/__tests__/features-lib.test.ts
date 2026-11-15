import type { CancellationPolicy, CommissionPolicy, PaymentOutcome } from '../src/api/types';
import { DEFAULT_NOTIFICATION_PREFERENCES, normalizeNotification, normalizeOffer, normalizePreferences, toList, toPreferencesBody } from '../src/api/pending';
import { bucketOf, nextPaymentDue, paidByTrip } from '../src/lib/bookings';
import { formatCountdown, remainingMs } from '../src/lib/countdown';
import { formatXof } from '../src/lib/format';
import { INCIDENT_CATEGORIES, mentionsCappedFee, paymentTone, preferenceLabels } from '../src/lib/labels';
import { computeAmounts, describeCancellationPolicy, describeCommission, hoursUntil, previewSentence, refundOnCancel } from '../src/lib/money';
import { routeForNotification } from '../src/lib/notificationRoute';
import { attemptAfter, IDEMPOTENCY_PATTERN, isValidPayPhone, newIdempotencyKey, outcomeFromPayment, startAttempt, viewOf } from '../src/lib/payment';
import { activeFilterCount, arriveBeforeIso, EMPTY_FILTERS, filterError, mergePlaceSuggestions, parseHm, savedFilters, savedSearchTitle, toFilterParams } from '../src/lib/search';
import { buildNewTrip, buildTripUpdate, parseFare, TripFormState } from '../src/trips/payload';
import { totalFor } from '../src/ui/TripCard';

const NBSP = ' ';
const percent: CommissionPolicy = { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' };
const policy: CancellationPolicy = { tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] };

describe('montants et commission (miroir de l’API)', () => {
  it('commission à la charge du conducteur : le passager paie le prix, le conducteur reçoit le net', () => {
    expect(computeAmounts(1000, 1, percent)).toEqual({ subtotalXof: 1000, commissionXof: 100, passengerPaysXof: 1000, driverNetXof: 900 });
    expect(computeAmounts(1000, 3, percent).driverNetXof).toBe(2700);
  });
  it('commission à la charge du passager : elle s’ajoute au total', () => {
    expect(computeAmounts(1000, 1, { ...percent, chargedTo: 'PASSENGER' })).toEqual({ subtotalXof: 1000, commissionXof: 100, passengerPaysXof: 1100, driverNetXof: 1000 });
  });
  it('commission fixe plafonnée au prix, trajet gratuit sans commission', () => {
    expect(computeAmounts(50, 1, { mode: 'FIXED', value: 200, chargedTo: 'DRIVER' })).toEqual({ subtotalXof: 50, commissionXof: 50, passengerPaysXof: 50, driverNetXof: 0 });
    expect(computeAmounts(0, 2, percent).commissionXof).toBe(0);
    expect(computeAmounts(-5, 1, percent).subtotalXof).toBe(0);
  });
  it('aperçu en français avec espaces insécables', () => {
    expect(previewSentence(1000, percent)).toBe(`Le passager paie ${formatXof(1000)}, tu reçois ${formatXof(900)} après commission (10 %).`);
    expect(previewSentence(0, percent)).toContain('gratuit');
    expect(describeCommission({ mode: 'FIXED', value: 200, chargedTo: 'DRIVER' })).toBe(`200${NBSP}FCFA par réservation`);
    expect(describeCommission({ mode: 'PERCENT', value: 7.5, chargedTo: 'DRIVER' })).toBe('7,5 %');
  });
  it('formatXof : espace insécable avant FCFA, 0 reste « 0 FCFA »', () => {
    expect(formatXof(0)).toBe(`0${NBSP}FCFA`);
    expect(formatXof(12500)).toContain(`${NBSP}FCFA`);
    expect(formatXof(null)).toBe('—');
  });
});

describe('annulation par le passager', () => {
  it('applique le palier selon les heures restantes (réservation acceptée)', () => {
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 1000, hoursBefore: 30, policy })).toEqual({ refundXof: 1000, penaltyXof: 0, penaltyPct: 0 });
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 1000, hoursBefore: 5, policy })).toEqual({ refundXof: 900, penaltyXof: 100, penaltyPct: 10 });
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 1000, hoursBefore: 1, policy })).toEqual({ refundXof: 500, penaltyXof: 500, penaltyPct: 50 });
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 1000, hoursBefore: -3, policy }).penaltyPct).toBe(50);
  });
  it('aucune pénalité tant que le conducteur n’a pas accepté, ni sans paiement', () => {
    expect(refundOnCancel({ status: 'PENDING', paidXof: 1000, hoursBefore: 1, policy })).toEqual({ refundXof: 1000, penaltyXof: 0, penaltyPct: 0 });
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 0, hoursBefore: 1, policy })).toEqual({ refundXof: 0, penaltyXof: 0, penaltyPct: 0 });
  });
  it('décrit le barème et calcule les heures restantes', () => {
    expect(describeCancellationPolicy(policy)).toEqual([
      '24 h ou plus avant le départ : annulation gratuite',
      '2 h ou plus avant le départ : 10 % du montant retenus',
      'Moins de 2 h avant le départ : 50 % du montant retenus',
    ]);
    expect(describeCancellationPolicy({ tiers: [{ minHours: 0, penaltyPct: 0 }] })).toEqual(['À tout moment : annulation gratuite']);
    expect(hoursUntil('2026-01-01T12:00:00Z', new Date('2026-01-01T10:30:00Z'))).toBe(1.5);
  });
});

describe('paiement : clé d’idempotence', () => {
  const outcome = (status: PaymentOutcome['status'], bookingStatus = 'PENDING'): PaymentOutcome => ({
    paymentId: 'p', bookingId: 'b', status, bookingStatus, amounts: { subtotalXof: 1, commissionXof: 0, passengerPaysXof: 1, driverNetXof: 1 }, method: 'MTN_MOMO', payerPhoneMasked: null, failureReason: null,
  });
  it('génère des clés conformes au motif de l’API et différentes à chaque tentative', () => {
    const keys = new Set(Array.from({ length: 50 }, () => newIdempotencyKey()));
    expect(keys.size).toBe(50);
    for (const k of keys) expect(k).toMatch(IDEMPOTENCY_PATTERN);
  });
  it('garde la clé tant qu’il n’y a pas d’échec confirmé, en change après un échec', () => {
    const a = startAttempt();
    expect(attemptAfter(a, null)).toBe(a); // réseau coupé : même clé pour la relance
    expect(attemptAfter(a, outcome('HELD'))).toBe(a);
    const next = attemptAfter(a, outcome('FAILED'));
    expect(next.key).not.toBe(a.key);
  });
  it('interprète le résultat', () => {
    expect(viewOf(null)).toBe('idle');
    expect(viewOf(outcome('HELD'))).toBe('confirmed');
    expect(viewOf(outcome('HELD', 'AWAITING_PAYMENT'))).toBe('failed');
    expect(viewOf(outcome('FAILED'))).toBe('failed');
    expect(viewOf(outcome('REFUNDED', 'EXPIRED'))).toBe('refunded');
  });
  it('un paiement en attente de confirmation n’est ni un échec ni un remboursement, et garde sa clé', () => {
    expect(viewOf(outcome('PENDING', 'AWAITING_PAYMENT'))).toBe('waiting');
    const a = startAttempt();
    expect(attemptAfter(a, outcome('PENDING', 'AWAITING_PAYMENT'))).toBe(a);
  });
  it('le paiement relu auprès du serveur devient un résultat : confirmé, refusé, remboursé ou encore en attente', () => {
    const record = (status: 'PENDING' | 'HELD' | 'FAILED' | 'REFUNDED' | 'RELEASED', booking = 'PENDING') => ({
      id: 'p', bookingId: 'b', status, subtotalXof: 3000, commissionXof: 300, passengerPaysXof: 3000, driverNetXof: 2700, method: 'MTN_MOMO', payerPhoneMasked: '******0000', failureReason: status === 'FAILED' ? 'Paiement refusé ou annulé' : null, booking: { status: booking },
    });
    expect(viewOf(outcomeFromPayment(record('HELD')))).toBe('confirmed');
    expect(viewOf(outcomeFromPayment(record('RELEASED', 'ACCEPTED')))).toBe('confirmed');
    expect(viewOf(outcomeFromPayment(record('FAILED')))).toBe('failed');
    expect(outcomeFromPayment(record('FAILED')).failureReason).toBe('Paiement refusé ou annulé');
    expect(viewOf(outcomeFromPayment(record('REFUNDED', 'CANCELLED')))).toBe('refunded');
    expect(viewOf(outcomeFromPayment(record('PENDING', 'AWAITING_PAYMENT')))).toBe('waiting');
  });
  it('valide le numéro Mobile Money', () => {
    expect(isValidPayPhone('+229 01 97 00 00 00')).toBe(true);
    expect(isValidPayPhone('0197000000')).toBe(true);
    expect(isValidPayPhone('abc')).toBe(false);
    expect(isValidPayPhone('12')).toBe(false);
  });
});

describe('compte à rebours', () => {
  it('calcule le temps restant sans passer sous zéro', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    expect(remainingMs('2026-01-01T10:15:00Z', now)).toBe(15 * 60_000);
    expect(remainingMs('2026-01-01T09:00:00Z', now)).toBe(0);
    expect(remainingMs(null, now)).toBeNull();
    expect(remainingMs('pas une date', now)).toBeNull();
  });
  it('formate minutes:secondes puis heures', () => {
    expect(formatCountdown(14 * 60_000 + 32_000)).toBe('14:32');
    expect(formatCountdown(5_000)).toBe('00:05');
    expect(formatCountdown(65 * 60_000)).toBe('1 h 05');
  });
});

describe('recherche : filtres', () => {
  const departAt = new Date('2026-03-10T05:00:00Z');
  it('lit une heure HH:MM', () => {
    expect(parseHm('08:30')).toBe(510);
    expect(parseHm('8h05')).toBe(485);
    expect(parseHm('25:00')).toBeNull();
    expect(parseHm('midi')).toBeNull();
  });
  it('place l’heure d’arrivée le jour du départ, heure du Bénin', () => {
    expect(arriveBeforeIso('08:30', departAt)).toBe('2026-03-10T07:30:00.000Z');
    expect(arriveBeforeIso('xx', departAt)).toBeUndefined();
  });
  it('convertit les filtres saisis en paramètres d’API', () => {
    const params = toFilterParams({ ...EMPTY_FILTERS, minFare: '500', maxFare: '2 000', minRating: 4, vehicleBrand: ' Toyota ', verifiedOnly: true, arriveBefore: '09:00', sort: 'price' }, departAt);
    expect(params).toMatchObject({ minFareXof: 500, maxFareXof: 2000, minRating: 4, vehicleBrand: 'Toyota', verifiedOnly: true, sort: 'price' });
    expect(params.arriveBefore?.toISOString()).toBe('2026-03-10T08:00:00.000Z');
    expect(toFilterParams(EMPTY_FILTERS, departAt)).toEqual({});
    expect(savedFilters(params)).not.toHaveProperty('arriveBefore');
  });
  it('signale les saisies invalides et compte les filtres actifs', () => {
    expect(filterError({ ...EMPTY_FILTERS, minFare: 'abc' })).toContain('minimal');
    expect(filterError({ ...EMPTY_FILTERS, maxFare: '1,5' })).toContain('maximal');
    expect(filterError({ ...EMPTY_FILTERS, minFare: '900', maxFare: '100' })).toContain('dépasse');
    expect(filterError({ ...EMPTY_FILTERS, arriveBefore: '99' })).toContain('Heure');
    expect(filterError(EMPTY_FILTERS)).toBeNull();
    expect(activeFilterCount({ ...EMPTY_FILTERS, minFare: '500', verifiedOnly: true })).toBe(2);
  });
  it('fusionne les suggestions sans doublon, points de rendez-vous d’abord', () => {
    const merged = mergePlaceSuggestions([{ label: 'Cotonou', location: { lat: 1, lng: 2 } }, { label: 'Calavi' }], [{ label: 'cotonou', kind: 'FREQUENT', trips: 4 }, { label: 'Gare', kind: 'MEETING_POINT', lat: 6.3, lng: 2.4 }]);
    expect(merged.map((m) => m.label)).toEqual(['cotonou', 'Gare', 'Calavi']);
    expect(merged[1].location).toEqual({ lat: 6.3, lng: 2.4 });
  });
  it('titre d’une recherche sauvegardée', () => {
    const base = { id: 's', createdAt: '', criteria: { origin: { lat: 0, lng: 0 }, destination: { lat: 0, lng: 0 }, seats: 1, radiusM: 1500, alerts: true, filters: {} } };
    expect(savedSearchTitle({ ...base, name: 'Travail' })).toBe('Travail');
    expect(savedSearchTitle({ ...base, name: null, criteria: { ...base.criteria, originLabel: 'A', destinationLabel: 'B' } })).toBe('A → B');
    expect(savedSearchTitle({ ...base, name: null })).toBe('Recherche sauvegardée');
  });
  it('prix total d’une carte de trajet', () => {
    expect(totalFor({ fareXof: 500, totalFareXof: 1000, seatsRequested: 2 })).toBe(1000);
    expect(totalFor({ fareXof: 500, seatsRequested: 3 })).toBe(1500);
    expect(totalFor({ fareXof: null })).toBeNull();
    expect(totalFor({ fareXof: 0, totalFareXof: 0 })).toBe(0);
  });
});

describe('publication : prix libre, brouillon, publication', () => {
  const now = new Date('2026-03-10T08:00:00Z');
  const state = (over: Partial<TripFormState> = {}): TripFormState => ({
    origin: { label: 'Cotonou', location: { lat: 6.37, lng: 2.39 } }, destination: { label: 'Porto-Novo', location: { lat: 6.49, lng: 2.63 } },
    departureAt: new Date('2026-03-10T10:00:00Z'), vehicle: { id: 'v1', seats: 3 }, seats: 4, detour: 10, fare: '1500', notes: ' ', preferences: {}, waypoints: [], declared: true, ...over,
  });
  it('accepte tout prix entier, y compris 0 et les montants élevés (aucun plafond)', () => {
    expect(parseFare('0')).toBe(0);
    expect(parseFare('250 000')).toBe(250000);
    expect(parseFare('')).toBeUndefined();
    expect(parseFare('12,5')).toBeNull();
    const free = buildNewTrip(state({ fare: '0' }), false, now);
    expect(free.ok && free.value.fareXof).toBe(0);
    const high = buildNewTrip(state({ fare: '1500000' }), false, now);
    expect(high.ok && high.value.fareXof).toBe(1500000);
  });
  it('limite les places au véhicule et n’envoie que ce qui est renseigné', () => {
    const r = buildNewTrip(state({ preferences: { smoking: false }, waypoints: [{ label: 'Abomey-Calavi', location: { lat: 6.45, lng: 2.35 } }] }), false, now);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.seats).toBe(3);
      expect(r.value.notes).toBeUndefined();
      expect(r.value.draft).toBeUndefined();
      expect(r.value.preferences).toEqual({ smoking: false });
      expect(r.value.waypoints).toEqual([{ label: 'Abomey-Calavi', lat: 6.45, lng: 2.35 }]);
    }
  });
  it('un brouillon accepte un prix absent et un départ passé ; la publication les refuse', () => {
    const draft = buildNewTrip(state({ fare: '', departureAt: new Date('2026-03-01T10:00:00Z') }), true, now);
    expect(draft.ok && draft.value.draft).toBe(true);
    expect(buildNewTrip(state({ fare: '' }), false, now)).toMatchObject({ ok: false, error: expect.stringContaining('prix') });
    expect(buildNewTrip(state({ departureAt: new Date('2026-03-10T08:01:00Z') }), false, now)).toMatchObject({ ok: false, error: expect.stringContaining('futur') });
    expect(buildNewTrip(state({ departureAt: new Date('2027-03-10T08:00:00Z') }), false, now)).toMatchObject({ ok: false, error: expect.stringContaining('90 jours') });
  });
  it('refuse les cas incomplets', () => {
    expect(buildNewTrip(state({ vehicle: undefined }), true, now)).toMatchObject({ ok: false });
    expect(buildNewTrip(state({ origin: null }), true, now)).toMatchObject({ ok: false });
    expect(buildNewTrip(state({ declared: false }), true, now)).toMatchObject({ ok: false });
    expect(buildNewTrip(state({ fare: 'abc' }), true, now)).toMatchObject({ ok: false, error: expect.stringContaining('Prix invalide') });
    expect(buildNewTrip(state({ regular: true, weekdays: [] }), false, now)).toMatchObject({ ok: false, error: expect.stringContaining('jour') });
  });
  it('modification : prix libre, départ futur exigé hors brouillon', () => {
    const base = { departureAt: new Date('2026-03-10T10:00:00Z'), seats: 2, detour: 10, fare: '0', notes: ' x ', preferences: { pets: true } };
    const ok = buildTripUpdate(base, false, now);
    expect(ok.ok && ok.value).toMatchObject({ fareXof: 0, notes: 'x', preferences: { pets: true } });
    expect(buildTripUpdate({ ...base, departureAt: new Date('2026-03-01T10:00:00Z') }, false, now).ok).toBe(false);
    expect(buildTripUpdate({ ...base, departureAt: new Date('2026-03-01T10:00:00Z') }, true, now).ok).toBe(true);
    expect(buildTripUpdate({ ...base, fare: 'x' }, true, now).ok).toBe(false);
  });
});

describe('réservations', () => {
  it('classe les réservations par onglet', () => {
    expect(bucketOf({ status: 'AWAITING_PAYMENT', phase: 'UPCOMING' })).toBe('upcoming');
    expect(bucketOf({ status: 'ACCEPTED', phase: 'CURRENT' })).toBe('upcoming');
    expect(bucketOf({ status: 'ACCEPTED', phase: 'PAST' })).toBe('done');
    for (const s of ['CANCELLED', 'REJECTED', 'EXPIRED'] as const) expect(bucketOf({ status: s, phase: 'UPCOMING' })).toBe('cancelled');
  });
  it('somme les montants payés par trajet, hors échecs', () => {
    expect(paidByTrip([
      { type: 'PAYMENT', status: 'HELD', tripId: 't1', amountXof: 1000 },
      { type: 'PAYMENT', status: 'REFUNDED', tripId: 't1', amountXof: 500 },
      { type: 'PAYMENT', status: 'FAILED', tripId: 't1', amountXof: 900 },
      { type: 'REFUND', status: 'DONE', tripId: 't1', amountXof: 400 },
    ])).toEqual({ t1: 1500 });
  });
  it('trouve la prochaine échéance de paiement', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    const items = [
      { id: 'a', status: 'AWAITING_PAYMENT' as const, expiresAt: '2026-01-01T10:20:00Z' },
      { id: 'b', status: 'AWAITING_PAYMENT' as const, expiresAt: '2026-01-01T10:05:00Z' },
      { id: 'c', status: 'AWAITING_PAYMENT' as const, expiresAt: '2026-01-01T09:00:00Z' },
      { id: 'd', status: 'PENDING' as const, expiresAt: '2026-01-01T10:01:00Z' },
    ];
    expect(nextPaymentDue(items, now)?.id).toBe('b');
    expect(nextPaymentDue([], now)).toBeNull();
  });
});

describe('libellés', () => {
  it('décrit les préférences renseignées seulement', () => {
    expect(preferenceLabels(null)).toEqual([]);
    expect(preferenceLabels({})).toEqual([]);
    expect(preferenceLabels({ smoking: false, music: 'LOW', pets: true, luggage: 'SMALL', conversation: 'QUIET', airConditioning: true })).toEqual([
      'Non-fumeur', 'Musique douce', 'Animaux acceptés', 'Petits bagages', 'Trajet calme', 'Climatisation',
    ]);
  });
  it('détecte un texte juridique qui parle encore de participation plafonnée', () => {
    expect(mentionsCappedFee(['La participation ne peut excéder le montant maximal affiché.'])).toBe(true);
    expect(mentionsCappedFee(['- Ma participation ne dépasse pas le plafond affiché.'])).toBe(true);
    expect(mentionsCappedFee(['Le prix est fixé librement.'])).toBe(false);
  });
  it('couvre les catégories d’incident de FEATURES.md et teinte les statuts de paiement', () => {
    expect(INCIDENT_CATEGORIES).toHaveLength(8);
    expect(paymentTone('HELD')).toBe('good');
    expect(paymentTone('FAILED')).toBe('bad');
    expect(paymentTone('DISPUTED')).toBe('warn');
    expect(paymentTone('REFUNDED')).toBe('neutral');
  });
});

describe('notifications : destination au toucher (nouveaux types)', () => {
  it('annulation côté passager : écran de remplacement ; côté conducteur : son trajet', () => {
    expect(routeForNotification({ type: 'TRIP_CANCELLED', bookingId: 'b1', tripId: 't1' })).toEqual({ pathname: '/replacement/[bookingId]', params: { bookingId: 'b1' } });
    expect(routeForNotification({ type: 'TRIP_CANCELLED', tripId: 't1' })).toEqual({ pathname: '/driver/trip/[id]', params: { id: 't1' } });
  });
  it('paiement, remboursement, reversement, identité, incident', () => {
    expect(routeForNotification({ type: 'PAYMENT_FAILED', bookingId: 'b1' })).toEqual({ pathname: '/payment/[bookingId]', params: { bookingId: 'b1' } });
    expect(routeForNotification({ type: 'PAYMENT_CONFIRMED', bookingId: 'b1' })?.pathname).toBe('/booking/[id]');
    expect(routeForNotification({ type: 'REFUND_DONE' })).toEqual({ pathname: '/transactions' });
    expect(routeForNotification({ type: 'PAYOUT_RECEIVED' })).toEqual({ pathname: '/payouts' });
    expect(routeForNotification({ type: 'IDENTITY_REJECTED' })).toEqual({ pathname: '/identity' });
    expect(routeForNotification({ type: 'VEHICLE_VERIFIED' })).toEqual({ pathname: '/driver/vehicles' });
    expect(routeForNotification({ type: 'INCIDENT_UPDATED', incidentId: 'i1' })).toEqual({ pathname: '/incident/[id]', params: { id: 'i1' } });
    expect(routeForNotification({ type: 'INCIDENT_UPDATED' })).toEqual({ pathname: '/incident' });
    expect(routeForNotification({ type: 'REPLACEMENT_OFFERED' })).toBeNull();
  });
});

describe('contrats non vérifiés : normalisation tolérante', () => {
  it('accepte un tableau ou une page, ignore le reste', () => {
    expect(toList([1])).toEqual([1]);
    expect(toList({ items: [2] })).toEqual([2]);
    expect(toList(null)).toEqual([]);
    expect(toList({ items: 'x' })).toEqual([]);
  });
  it('notification : titre et texte de repli, dates absentes', () => {
    expect(normalizeNotification(null)).toBeNull();
    expect(normalizeNotification({ type: 'X' })).toBeNull();
    const n = normalizeNotification({ id: 'n1', type: 'PAYMENT_CONFIRMED', payload: { title: 'Paiement', body: 'ok' }, readAt: '2026-01-01T00:00:00Z' });
    expect(n).toMatchObject({ id: 'n1', title: 'Paiement', body: 'ok', readAt: '2026-01-01T00:00:00Z', archivedAt: null });
    expect(normalizeNotification({ id: 'n2' })?.title).toBe('Notification');
  });
  it('préférences : valeurs par défaut si la réponse est inattendue', () => {
    expect(normalizePreferences(undefined)).toBe(DEFAULT_NOTIFICATION_PREFERENCES);
    const p = normalizePreferences({ mutedTypes: ['REVIEW', 3], allowPush: false, allowEmail: true, quietStartHour: 23, quietEndHour: 7 });
    expect(p.disabledTypes).toEqual(['REVIEW']);
    expect(p.channels).toEqual({ push: false, sms: true, email: true });
    expect(p.quietHours).toEqual({ enabled: true, start: '23:00', end: '07:00' });
    expect(toPreferencesBody(p)).toEqual({ allowPush: false, allowSms: true, allowEmail: true, mutedTypes: ['REVIEW'], quietStartHour: 23, quietEndHour: 7 });
  });
  it('offre de remplacement : trajet imbriqué ou à plat, rejet sans trajet', () => {
    expect(normalizeOffer({})).toBeNull();
    expect(normalizeOffer('x')).toBeNull();
    const nested = normalizeOffer({ id: 'o1', status: 'OFFERED', trip: { id: 't9', originLabel: 'A', destinationLabel: 'B', departureAt: 'd', seatsAvailable: 2, fareXof: 0, driver: { firstName: 'Awa', rating: 4.5 } } });
    expect(nested).toMatchObject({ id: 'o1', tripId: 't9', seatsAvailable: 2, fareXof: 0, driverFirstName: 'Awa', driverRating: 4.5, status: 'OFFERED' });
    expect(normalizeOffer({ offerId: 'o7', tripId: 't2', status: 'WHATEVER', originLabel: 'A' })).toMatchObject({ id: 'o7', status: 'OFFERED', fareXof: null });
  });
});
