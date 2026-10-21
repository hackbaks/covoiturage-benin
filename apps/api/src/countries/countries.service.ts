import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ActivationStatus, Prisma, VerificationStatus } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { SETTING_SCHEMAS, SettingKey } from '../admin/admin-settings.service';
import { isValidTimeZone } from '../common/timezone';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_BOOKING_RESPONSE_HOURS, DEFAULT_TRIPS_PER_24H, SettingOrigin, SettingsService } from '../settings/settings.service';
import { DEFAULT_DOCUMENT_REQUIREMENTS, DocumentRequirements, pickDocumentRequirements } from '../drivers/document-requirements';
import { evaluateEligibility, evaluateVehicles, withVehicles } from '../drivers/eligibility';
import { DEFAULT_FARE_CAP } from '../trips/fare';
import { CorridorLike, LatLngLike, decideCorridor } from './corridor-rules';
import { DEFAULT_CORRIDOR_RADIUS_KM, ZERO_DECIMAL_CURRENCIES, isSupportedCurrency } from './countries.constants';

const slugify = (name: string) =>
  name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Clés de réglage par pays que l'écran d'administration montre avec leur valeur par défaut et l'origine de la valeur effective. */
export const EFFECTIVE_SETTING_KEYS = ['fare.cap', 'corridors.required', 'corridors.radiusKm', 'limits.tripsPer24h', 'booking.responseHours', 'drivers.documents'] as const;
export type EffectiveSettingKey = (typeof EFFECTIVE_SETTING_KEYS)[number];

/** Valeur par défaut du code pour chaque clé (celle qui s'applique quand ni le pays ni le global ne la fixent). */
export const SETTING_DEFAULT_VALUES: Record<EffectiveSettingKey, unknown> = {
  'fare.cap': DEFAULT_FARE_CAP,
  'corridors.required': false,
  'corridors.radiusKm': DEFAULT_CORRIDOR_RADIUS_KM,
  'limits.tripsPer24h': DEFAULT_TRIPS_PER_24H,
  'booking.responseHours': DEFAULT_BOOKING_RESPONSE_HOURS,
  'drivers.documents': pickDocumentRequirements(DEFAULT_DOCUMENT_REQUIREMENTS),
};

/** Politique de pièces hypothétique soumise à l'aperçu de blocage (la `version` n'a pas de sens : rien n'est publié). */
export type HypotheticalRequirements = Pick<DocumentRequirements, 'driver' | 'vehicle' | 'expiryRequired'>;

/** Valide le corps de l'aperçu avec le schéma du réglage `drivers.documents` (mêmes types admis, mêmes bornes), sans `version`. */
export function parseHypotheticalRequirements(body: unknown): HypotheticalRequirements {
  const parsed = SETTING_SCHEMAS['drivers.documents'].omit({ version: true }).safeParse(body);
  if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => `${i.path.join('.') || 'corps'} : ${i.message}`));
  return parsed.data;
}

export interface CountryInput {
  isoCode: string;
  name: string;
  currencyCode: string;
  timezone: string;
}

/** Pays, villes et corridors : lecture pour tous, écriture par le super-administrateur, chaque écriture est auditée. */
@Injectable()
export class CountriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ lecture

  /** Pays ouverts au public (liste que l'application propose). */
  listActive() {
    return this.prisma.country.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: { id: true, isoCode: true, name: true, currencyCode: true, timezone: true },
    });
  }

  listAll() {
    return this.prisma.country.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { cities: true, corridors: true, trips: true, users: true } } },
    });
  }

  async get(id: string) {
    const country = await this.prisma.country.findUnique({ where: { id } });
    if (!country) throw new NotFoundException('Pays introuvable');
    return country;
  }

  /** Un pays inactif n'accepte plus de nouvelle publication ni de nouvelle réservation. */
  async getActive(id: string) {
    const country = await this.get(id);
    if (country.status !== 'ACTIVE') throw new UnprocessableEntityException("Le service n'est pas ouvert dans ce pays");
    return country;
  }

  /** Corridors ouverts d'un pays, avec leurs villes (ce que l'application affiche). */
  async openCorridors(countryId: string) {
    const rows = await this.prisma.corridor.findMany({
      where: { countryId, status: 'ACTIVE', originCity: { status: 'ACTIVE' }, destinationCity: { status: 'ACTIVE' } },
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
      include: { originCity: true, destinationCity: true },
    });
    return rows.map((c) => ({
      id: c.id,
      displayOrder: c.displayOrder,
      maxFareXof: c.maxFareXof,
      origin: { id: c.originCity.id, name: c.originCity.name, slug: c.originCity.slug, lat: c.originCity.latitude, lng: c.originCity.longitude },
      destination: { id: c.destinationCity.id, name: c.destinationCity.name, slug: c.destinationCity.slug, lat: c.destinationCity.latitude, lng: c.destinationCity.longitude },
    }));
  }

  /** Plafond de prix du pays tel qu'il s'applique (public). */
  async farePolicy(countryId: string) {
    const cap = await this.settings.fareCap(countryId);
    return { enabled: cap.enabled, perKmXof: cap.perKmXof, marginPct: cap.marginPct };
  }

  /**
   * Politique de prix complète d'un pays pour l'écran de publication : le plafond (`farePolicy`, inchangé), la devise
   * et l'obligation de choisir un corridor ouvert (réglage `corridors.required`).
   */
  async farePolicyView(countryId: string) {
    const country = await this.get(countryId);
    const [cap, corridorsRequired] = await Promise.all([this.farePolicy(countryId), this.settings.corridorsRequired(countryId)]);
    return { ...cap, corridorsRequired, currencyCode: country.currencyCode };
  }

  /** Pièces exigées pour devenir conducteur et publier dans le pays (réglage `drivers.documents`, repli sur les valeurs par défaut). */
  async documentRequirements(countryId: string) {
    await this.get(countryId);
    return pickDocumentRequirements(await this.settings.documentRequirements(countryId));
  }

  listCities(countryId: string) {
    return this.prisma.city.findMany({ where: { countryId }, orderBy: { name: 'asc' } });
  }

  listCorridors(countryId: string) {
    return this.prisma.corridor.findMany({
      where: { countryId },
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
      include: { originCity: { select: { id: true, name: true, status: true } }, destinationCity: { select: { id: true, name: true, status: true } } },
    });
  }

  // ------------------------------------------------------------ rattachement

  /**
   * Corridor d'un trajet. Un corridor demandé doit être ouvert et coller au trajet ; sinon le plus proche est détecté.
   * Si le pays rend le corridor obligatoire (`corridors.required`) et qu'aucun ne convient, le trajet est refusé.
   * Un brouillon n'est jamais refusé : la règle s'applique à la publication.
   */
  async resolveCorridor(
    countryId: string,
    origin: LatLngLike,
    destination: LatLngLike,
    opts: { requestedId?: string | null; draft?: boolean } = {},
  ): Promise<string | null> {
    const [rows, required, radiusKm] = await Promise.all([
      this.prisma.corridor.findMany({
        where: { countryId },
        include: { originCity: true, destinationCity: true },
      }),
      this.settings.corridorsRequired(countryId),
      this.settings.corridorRadiusKm(countryId),
    ]);
    const corridors: CorridorLike[] = rows.map((c) => ({
      id: c.id,
      active: c.status === 'ACTIVE',
      displayOrder: c.displayOrder,
      origin: { lat: c.originCity.latitude, lng: c.originCity.longitude, active: c.originCity.status === 'ACTIVE' },
      destination: { lat: c.destinationCity.latitude, lng: c.destinationCity.longitude, active: c.destinationCity.status === 'ACTIVE' },
    }));
    const verdict = decideCorridor({
      requestedId: opts.requestedId,
      corridors,
      origin,
      destination,
      radiusM: radiusKm * 1000,
      required: required && !opts.draft,
    });
    if (!verdict.ok) {
      if (opts.draft && !opts.requestedId) return null;
      throw new UnprocessableEntityException(verdict.reason);
    }
    return verdict.corridorId;
  }

  // ------------------------------------------------------------------ écriture

  private validateCountry(input: CountryInput) {
    if (!/^[A-Z]{2}$/.test(input.isoCode)) throw new BadRequestException('Le code pays est composé de 2 lettres majuscules (ISO 3166-1), par exemple BJ');
    if (!input.name.trim()) throw new BadRequestException('Le nom du pays est obligatoire');
    if (!isSupportedCurrency(input.currencyCode)) {
      throw new BadRequestException(`Devise non gérée : ${input.currencyCode}. Devises sans décimale acceptées : ${ZERO_DECIMAL_CURRENCIES.join(', ')}`);
    }
    if (!isValidTimeZone(input.timezone)) throw new BadRequestException('Fuseau horaire inconnu (format IANA, par exemple Africa/Porto-Novo)');
  }

  async createCountry(adminId: string, input: CountryInput) {
    this.validateCountry(input);
    try {
      // Un nouveau pays naît inactif : il faut d'abord y configurer villes, corridors et réglages.
      const country = await this.prisma.country.create({ data: { ...input, name: input.name.trim(), status: 'INACTIVE' } });
      // Version 1 des règles financières : copie de celles du pays par défaut, à ajuster avant d'ouvrir le pays.
      const [commission, cancellation] = await Promise.all([this.settings.commissionVersion(), this.settings.cancellationVersion()]);
      const why = { adminId, reason: 'Copie des règles du pays par défaut à la création du pays' };
      await this.settings.publishCommission(country.id, commission.policy, why);
      await this.settings.publishCancellation(country.id, cancellation.policy, why);
      await this.audit.record(adminId, 'COUNTRY_CREATED', { type: 'Country', id: country.id }, { isoCode: country.isoCode });
      return country;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Ce pays existe déjà');
      throw e;
    }
  }

  async updateCountry(adminId: string, id: string, patch: Partial<Omit<CountryInput, 'isoCode'>>) {
    const current = await this.get(id);
    // Les champs absents de la requête arrivent à `undefined` : ils ne doivent pas écraser les valeurs actuelles.
    const given = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as typeof patch;
    const next = { ...current, ...given };
    this.validateCountry(next);
    // Changer la devise d'un pays qui a déjà des trajets (donc des paiements) fausserait l'historique.
    // Le fuseau, lui, peut changer : tous les instants sont stockés en UTC.
    if (given.currencyCode && given.currencyCode !== current.currencyCode && (await this.prisma.trip.count({ where: { countryId: id } })) > 0) {
      throw new ConflictException('La devise ne peut plus changer : des trajets existent déjà dans ce pays');
    }
    const updated = await this.prisma.country.update({
      where: { id },
      data: { name: next.name.trim(), currencyCode: next.currencyCode, timezone: next.timezone },
    });
    await this.audit.record(adminId, 'COUNTRY_UPDATED', { type: 'Country', id }, { before: { name: current.name, currencyCode: current.currencyCode, timezone: current.timezone }, after: { name: updated.name, currencyCode: updated.currencyCode, timezone: updated.timezone } });
    return updated;
  }

  async setCountryStatus(adminId: string, id: string, status: ActivationStatus, reason: string) {
    const country = await this.get(id);
    if (status === 'INACTIVE') {
      const others = await this.prisma.country.count({ where: { status: 'ACTIVE', id: { not: id } } });
      if (others === 0) throw new ConflictException('Au moins un pays doit rester actif');
    }
    const updated = await this.prisma.country.update({ where: { id }, data: { status } });
    await this.audit.record(adminId, status === 'ACTIVE' ? 'COUNTRY_ACTIVATED' : 'COUNTRY_DEACTIVATED', { type: 'Country', id }, { from: country.status, to: status, reason });
    return updated;
  }

  async createCity(adminId: string, countryId: string, input: { name: string; latitude: number; longitude: number }) {
    await this.get(countryId);
    const name = input.name.trim();
    const slug = slugify(name);
    if (!name || !slug) throw new BadRequestException('Nom de ville invalide');
    try {
      const city = await this.prisma.city.create({ data: { countryId, name, slug, latitude: input.latitude, longitude: input.longitude } });
      await this.audit.record(adminId, 'CITY_CREATED', { type: 'City', id: city.id }, { countryId, name });
      return city;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Cette ville existe déjà dans ce pays');
      throw e;
    }
  }

  async setCityStatus(adminId: string, cityId: string, status: ActivationStatus, reason: string) {
    const city = await this.prisma.city.findUnique({ where: { id: cityId } });
    if (!city) throw new NotFoundException('Ville introuvable');
    const updated = await this.prisma.city.update({ where: { id: cityId }, data: { status } });
    await this.audit.record(adminId, status === 'ACTIVE' ? 'CITY_ACTIVATED' : 'CITY_DEACTIVATED', { type: 'City', id: cityId }, { from: city.status, to: status, reason });
    return updated;
  }

  async createCorridor(adminId: string, countryId: string, input: { originCityId: string; destinationCityId: string; displayOrder?: number }) {
    await this.get(countryId);
    if (input.originCityId === input.destinationCityId) throw new BadRequestException("L'origine et la destination doivent être deux villes différentes");
    const cities = await this.prisma.city.findMany({ where: { id: { in: [input.originCityId, input.destinationCityId] } } });
    if (cities.length !== 2 || cities.some((c) => c.countryId !== countryId)) {
      throw new BadRequestException("Les deux villes doivent exister et appartenir à ce pays");
    }
    try {
      // Un corridor naît fermé : l'ouverture est une décision séparée, motivée et auditée.
      const corridor = await this.prisma.corridor.create({
        data: { countryId, originCityId: input.originCityId, destinationCityId: input.destinationCityId, displayOrder: input.displayOrder ?? 0, status: 'INACTIVE' },
      });
      await this.audit.record(adminId, 'CORRIDOR_CREATED', { type: 'Corridor', id: corridor.id }, { countryId, originCityId: input.originCityId, destinationCityId: input.destinationCityId });
      return corridor;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Ce corridor existe déjà (il est orienté : l’aller et le retour sont deux corridors)');
      throw e;
    }
  }

  async setCorridorStatus(adminId: string, corridorId: string, status: ActivationStatus, reason: string) {
    const corridor = await this.prisma.corridor.findUnique({ where: { id: corridorId }, include: { originCity: true, destinationCity: true } });
    if (!corridor) throw new NotFoundException('Corridor introuvable');
    if (status === 'ACTIVE' && (corridor.originCity.status !== 'ACTIVE' || corridor.destinationCity.status !== 'ACTIVE')) {
      throw new ConflictException("Une des deux villes est fermée : rouvrez-la avant d'ouvrir ce corridor");
    }
    const updated = await this.prisma.corridor.update({ where: { id: corridorId }, data: { status } });
    await this.audit.record(adminId, status === 'ACTIVE' ? 'CORRIDOR_OPENED' : 'CORRIDOR_CLOSED', { type: 'Corridor', id: corridorId }, { from: corridor.status, to: status, reason });
    return updated;
  }

  /** Plafond de prix propre à un corridor (prix maximal par place), ou `null` pour le retirer. Sans effet tant que `fare.cap` n'est pas activé. */
  async setCorridorFareCap(adminId: string, corridorId: string, maxFareXof: number | null, reason: string) {
    const corridor = await this.prisma.corridor.findUnique({ where: { id: corridorId } });
    if (!corridor) throw new NotFoundException('Corridor introuvable');
    if (maxFareXof !== null && (!Number.isInteger(maxFareXof) || maxFareXof < 0 || maxFareXof > 1_000_000)) {
      throw new BadRequestException('Le plafond est un entier de FCFA entre 0 et 1 000 000');
    }
    const updated = await this.prisma.corridor.update({ where: { id: corridorId }, data: { maxFareXof } });
    await this.audit.record(adminId, 'CORRIDOR_FARE_CAP_CHANGED', { type: 'Corridor', id: corridorId }, { before: corridor.maxFareXof, after: maxFareXof, reason });
    return updated;
  }

  /** Plafond propre à un corridor, ou `null`. */
  async corridorFareCap(corridorId: string | null | undefined): Promise<number | null> {
    if (!corridorId) return null;
    return (await this.prisma.corridor.findUnique({ where: { id: corridorId }, select: { maxFareXof: true } }))?.maxFareXof ?? null;
  }

  // ------------------------------------------------------- réglages par pays

  async countrySettings(countryId: string) {
    await this.get(countryId);
    const rows = await this.prisma.countrySetting.findMany({ where: { countryId }, orderBy: { key: 'asc' } });
    // Les lignes restent celles des seuls réglages propres au pays ; `origin` et `default` s'y ajoutent (la liste complète est dans `effectiveSettings`).
    return rows.map((r) => ({
      key: r.key, value: r.value, updatedAt: r.updatedAt, origin: 'country' as SettingOrigin,
      default: r.key in SETTING_DEFAULT_VALUES ? SETTING_DEFAULT_VALUES[r.key as EffectiveSettingKey] : null,
    }));
  }

  /**
   * Pour chaque clé connue : la valeur effective dans ce pays, la valeur par défaut du serveur et l'origine de la valeur
   * effective (`country` | `global` | `default`). Les valeurs viennent des mêmes lecteurs que le reste de l'API.
   */
  async effectiveSettings(countryId: string) {
    await this.get(countryId);
    const [fareCap, required, radius, perDay, responseHours, documents] = await Promise.all([
      this.settings.fareCap(countryId),
      this.settings.corridorsRequired(countryId),
      this.settings.corridorRadiusKm(countryId),
      this.settings.maxTripsPer24h(countryId),
      this.settings.bookingResponseHours(countryId),
      this.settings.documentRequirements(countryId),
    ]);
    const values: Record<EffectiveSettingKey, unknown> = {
      'fare.cap': fareCap, 'corridors.required': required, 'corridors.radiusKm': radius, 'limits.tripsPer24h': perDay,
      'booking.responseHours': responseHours, 'drivers.documents': pickDocumentRequirements(documents),
    };
    const origins = await Promise.all(EFFECTIVE_SETTING_KEYS.map((k) => this.settings.originOf(k, countryId)));
    return {
      countryId,
      effective: Object.fromEntries(EFFECTIVE_SETTING_KEYS.map((k, i) => [k, { value: values[k], default: SETTING_DEFAULT_VALUES[k], origin: origins[i] }])) as
        Record<EffectiveSettingKey, { value: unknown; default: unknown; origin: SettingOrigin }>,
    };
  }

  /**
   * Aperçu de blocage (sans effet de bord, rien n'est écrit) : combien de conducteurs approuvés et non suspendus du pays, et de
   * leurs véhicules actifs, deviendraient non publiables avec la politique de pièces proposée par rapport à l'actuelle.
   * Aucune règle propre : `evaluateEligibility` + `evaluateVehicles` + `withVehicles`, exactement ce que contrôle la publication.
   */
  async previewDocumentRequirements(countryId: string, proposed: HypotheticalRequirements, now = new Date()) {
    await this.get(countryId);
    const current = await this.settings.documentRequirements(countryId);
    const next: DocumentRequirements = { ...current, ...proposed };
    let blockedDrivers = 0;
    let blockedVehicles = 0;
    let cursor: string | undefined;
    for (;;) {
      const drivers = await this.prisma.driver.findMany({
        where: { verificationStatus: VerificationStatus.VERIFIED, suspended: false, user: { countryId, status: 'ACTIVE' } },
        select: {
          userId: true, verificationStatus: true, suspended: true,
          vehicles: { select: { id: true, plate: true, active: true } },
          documents: { select: { type: true, expiresAt: true, status: true, vehicleId: true, createdAt: true } },
        },
        orderBy: { userId: 'asc' },
        take: 200,
        ...(cursor ? { skip: 1, cursor: { userId: cursor } } : {}),
      });
      if (!drivers.length) break;
      cursor = drivers[drivers.length - 1].userId;
      for (const d of drivers) {
        const publishable = (req: DocumentRequirements) => withVehicles(
          evaluateEligibility({ verificationStatus: d.verificationStatus, suspended: d.suspended, vehicleCount: d.vehicles.length, documents: d.documents }, now, req.driver),
          evaluateVehicles(d.vehicles, d.documents, req, now),
        ).eligible;
        if (publishable(current) && !publishable(next)) blockedDrivers++;
        const before = new Map(evaluateVehicles(d.vehicles, d.documents, current, now).map((v) => [v.vehicleId, v.publishable]));
        for (const v of evaluateVehicles(d.vehicles, d.documents, next, now)) if (before.get(v.vehicleId) && !v.publishable) blockedVehicles++;
      }
    }
    return { blockedDrivers, blockedVehicles };
  }

  async setCountrySetting(adminId: string, countryId: string, key: string, value: unknown, reason?: string) {
    await this.get(countryId);
    if (!(key in SETTING_SCHEMAS)) throw new NotFoundException('Paramètre inconnu');
    const why = reason?.trim() ?? '';
    if (why.length < 5 || why.length > 300) throw new BadRequestException('Un motif de 5 à 300 caractères est obligatoire pour modifier un paramètre');
    const parsed = SETTING_SCHEMAS[key as SettingKey].safeParse(value);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => `${i.path.join('.') || key} : ${i.message}`));
    const before = await this.prisma.countrySetting.findUnique({ where: { countryId_key: { countryId, key } } });
    await this.settings.set(key, parsed.data, countryId);
    await this.audit.record(adminId, 'COUNTRY_SETTING_CHANGED', { type: 'Country', id: countryId }, { key, before: (before?.value ?? null) as never, after: parsed.data as never, reason: why });
    return { countryId, key, value: parsed.data };
  }

  async clearCountrySetting(adminId: string, countryId: string, key: string, reason?: string) {
    await this.get(countryId);
    const why = reason?.trim() ?? '';
    if (why.length < 5 || why.length > 300) throw new BadRequestException('Un motif de 5 à 300 caractères est obligatoire');
    const before = await this.prisma.countrySetting.findUnique({ where: { countryId_key: { countryId, key } } });
    if (!before) throw new NotFoundException('Aucun réglage propre à ce pays pour cette clé');
    await this.settings.clearForCountry(key, countryId);
    await this.audit.record(adminId, 'COUNTRY_SETTING_CLEARED', { type: 'Country', id: countryId }, { key, before: before.value as never, reason: why });
    return { countryId, key, cleared: true };
  }
}
