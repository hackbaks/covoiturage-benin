import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { cleanPreferences, TripPreferencesDto } from './trip-preferences';
import { TripStatus } from '@prisma/client';
import { TRIP_TRANSITIONS, canTripTransition, cutoff, isArchivable, isDeletable, isFull, phaseOf, visibleUntil, withDerived } from './trip-rules';

const NOW = new Date('2026-10-12T10:00:00Z');
const future = new Date(NOW.getTime() + 3_600_000);
const past = new Date(NOW.getTime() - 3_600_000);

describe('statut « complet » et phases', () => {
  it('un trajet publié sans place restante est complet', () => {
    expect(isFull({ status: 'SCHEDULED', seatsAvailable: 0 })).toBe(true);
    expect(isFull({ status: 'SCHEDULED', seatsAvailable: 1 })).toBe(false);
  });
  it("un trajet annulé ou brouillon n'est jamais « complet »", () => {
    expect(isFull({ status: 'CANCELLED', seatsAvailable: 0 })).toBe(false);
    expect(isFull({ status: 'DRAFT', seatsAvailable: 0 })).toBe(false);
  });
  it('distingue les phases', () => {
    expect(phaseOf({ status: 'DRAFT', departureAt: future }, NOW)).toBe('DRAFT');
    expect(phaseOf({ status: 'SCHEDULED', departureAt: future }, NOW)).toBe('UPCOMING');
    expect(phaseOf({ status: 'SCHEDULED', departureAt: past }, NOW)).toBe('PAST');
    expect(phaseOf({ status: 'IN_PROGRESS', departureAt: past }, NOW)).toBe('IN_PROGRESS');
    expect(phaseOf({ status: 'COMPLETED', departureAt: past }, NOW)).toBe('PAST');
    expect(phaseOf({ status: 'ARCHIVED', departureAt: past }, NOW)).toBe('ARCHIVED');
  });
  it('ajoute les champs calculés sans modifier l’original', () => {
    const t = Object.freeze({ status: 'SCHEDULED' as const, seatsAvailable: 0, departureAt: future });
    expect(withDerived(t, NOW)).toMatchObject({ full: true, phase: 'UPCOMING' });
  });
});

describe('archivage et suppression', () => {
  it('archive les trajets terminés, annulés ou passés', () => {
    expect(isArchivable({ status: 'COMPLETED', departureAt: past }, NOW)).toBe(true);
    expect(isArchivable({ status: 'CANCELLED', departureAt: future }, NOW)).toBe(true);
    expect(isArchivable({ status: 'SCHEDULED', departureAt: past }, NOW)).toBe(true);
    expect(isArchivable({ status: 'SCHEDULED', departureAt: future }, NOW)).toBe(false);
    expect(isArchivable({ status: 'IN_PROGRESS', departureAt: past }, NOW)).toBe(false);
  });
  it('ne supprime que brouillons et trajets publiés', () => {
    expect(isDeletable('DRAFT')).toBe(true);
    expect(isDeletable('SCHEDULED')).toBe(true);
    expect(isDeletable('COMPLETED')).toBe(false);
    expect(isDeletable('IN_PROGRESS')).toBe(false);
  });
  it('calcule les bornes en jours', () => {
    expect(cutoff(NOW, 30).toISOString()).toBe('2026-09-12T10:00:00.000Z');
    expect(visibleUntil(NOW, 30).toISOString()).toBe('2026-11-11T10:00:00.000Z');
  });
});

describe('préférences (liste fermée)', () => {
  const check = (o: object) => validate(plainToInstance(TripPreferencesDto, o), { whitelist: true, forbidNonWhitelisted: true });
  it('accepte des préférences valides, toutes facultatives', async () => {
    expect(await check({})).toHaveLength(0);
    expect(await check({ smoking: false, music: 'LOW', pets: true, luggage: 'SMALL', conversation: 'QUIET', airConditioning: true })).toHaveLength(0);
  });
  it('refuse une valeur hors liste ou un champ inconnu', async () => {
    expect(await check({ music: 'LOUD' })).not.toHaveLength(0);
    expect(await check({ smoking: 'oui' })).not.toHaveLength(0);
    expect(await check({ religion: 'x' })).not.toHaveLength(0);
  });
  it('nettoie les valeurs indéfinies', () => {
    expect(cleanPreferences({ smoking: true, music: undefined })).toEqual({ smoking: true });
    expect(cleanPreferences({})).toBeNull();
    expect(cleanPreferences(undefined)).toBeNull();
  });
});

describe('machine à états d’un trajet', () => {
  const all = Object.keys(TRIP_TRANSITIONS) as TripStatus[];

  it('autorise le cycle de vie normal', () => {
    expect(canTripTransition('DRAFT', 'SCHEDULED')).toBe(true);
    expect(canTripTransition('SCHEDULED', 'IN_PROGRESS')).toBe(true);
    expect(canTripTransition('IN_PROGRESS', 'COMPLETED')).toBe(true);
    expect(canTripTransition('SCHEDULED', 'CANCELLED')).toBe(true);
    expect(canTripTransition('COMPLETED', 'ARCHIVED')).toBe(true);
  });
  it('n’autorise aucun retour en arrière', () => {
    for (const [from, to] of [['COMPLETED', 'IN_PROGRESS'], ['IN_PROGRESS', 'SCHEDULED'], ['CANCELLED', 'SCHEDULED'], ['ARCHIVED', 'SCHEDULED'], ['SCHEDULED', 'DRAFT']] as [TripStatus, TripStatus][]) {
      expect(canTripTransition(from, to)).toBe(false);
    }
  });
  it('un trajet en cours ne s’annule pas, un trajet terminé ou archivé ne se rouvre pas', () => {
    expect(canTripTransition('IN_PROGRESS', 'CANCELLED')).toBe(false);
    for (const to of all) expect(canTripTransition('ARCHIVED', to)).toBe(false);
  });
  it('aucun état ne se réécrit lui-même et tout état est décrit', () => {
    for (const s of all) expect(canTripTransition(s, s)).toBe(false);
    expect(all.sort()).toEqual(['ARCHIVED', 'CANCELLED', 'COMPLETED', 'DRAFT', 'IN_PROGRESS', 'SCHEDULED']);
  });
});
