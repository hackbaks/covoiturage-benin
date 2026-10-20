'use server';

import { api } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';
import { readReason, REASON_RULES } from '@/lib/reason';
import { CFG, type CountryRow } from '@/lib/stage8-config-api';
import { countryFromForm, toNumber, validateCity, validateCountry } from '@/lib/stage8-config-logic';
import { done, failTo } from '@/lib/stage8-config-server';

export async function createCountry(formData: FormData) {
  const input = countryFromForm(formData);
  const error = validateCountry(input, true);
  if (error) return failTo(error, '/pays/nouveau');
  const r = await api<CountryRow>(CFG.countries, { method: 'POST', body: input });
  return done(r, 'Pays créé, fermé pour le moment : configurez ses villes, ses corridors et ses règles, puis ouvrez-le.', r.data ? `/pays/${r.data.id}` : '/pays', '/pays/nouveau');
}

export async function updateCountry(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return failTo('Identifiant de pays invalide.', '/pays');
  const { name, currencyCode, timezone } = countryFromForm(formData);
  const error = validateCountry({ name, currencyCode, timezone }, false);
  if (error) return failTo(error, `/pays/${id}`);
  const r = await api(CFG.country(id), { method: 'PUT', body: { name, currencyCode, timezone } });
  return done(r, 'Pays enregistré.', `/pays/${id}`);
}

/** Ouvrir ou fermer un pays (motif obligatoire, journalisé). */
export async function setCountryStatus(formData: FormData) {
  const id = String(formData.get('id'));
  const status = String(formData.get('status'));
  if (!isUuid(id) || (status !== 'ACTIVE' && status !== 'INACTIVE')) return failTo('Demande invalide.', '/pays');
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return failTo((e as Error).message, `/pays/${id}`);
  }
  const r = await api(CFG.countryStatus(id), { method: 'POST', body: { status, reason } });
  return done(r, status === 'ACTIVE' ? 'Pays ouvert.' : 'Pays fermé : plus de nouvelle publication ni de nouvelle réservation.', `/pays/${id}`);
}

export async function createCity(formData: FormData) {
  const countryId = String(formData.get('countryId'));
  const back = `/pays/villes?pays=${countryId}`;
  if (!isUuid(countryId)) return failTo('Identifiant de pays invalide.', '/pays');
  const name = String(formData.get('name') ?? '').trim();
  const latitude = toNumber(formData.get('latitude'));
  const longitude = toNumber(formData.get('longitude'));
  const error = validateCity(name, latitude, longitude);
  if (error) return failTo(error, back);
  const r = await api(CFG.cities(countryId), { method: 'POST', body: { name, latitude, longitude } });
  return done(r, 'Ville ajoutée.', back);
}

export async function setCityStatus(formData: FormData) {
  const id = String(formData.get('id'));
  const countryId = String(formData.get('countryId'));
  const status = String(formData.get('status'));
  const back = `/pays/villes?pays=${countryId}`;
  if (!isUuid(id) || !isUuid(countryId) || (status !== 'ACTIVE' && status !== 'INACTIVE')) return failTo('Demande invalide.', '/pays');
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return failTo((e as Error).message, back);
  }
  const r = await api(CFG.cityStatus(id), { method: 'POST', body: { status, reason } });
  return done(r, status === 'ACTIVE' ? 'Ville rouverte.' : 'Ville fermée.', back);
}
