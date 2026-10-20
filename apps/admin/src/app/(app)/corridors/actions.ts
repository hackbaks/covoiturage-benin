'use server';

import { api } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';
import { readReason, REASON_RULES } from '@/lib/reason';
import { CFG, type CorridorRow } from '@/lib/stage8-config-api';
import { parseFareCap, sameCity } from '@/lib/stage8-config-logic';
import { done, failTo } from '@/lib/stage8-config-server';

/** Crée le corridor (fermé), puis applique le plafond de prix s'il est saisi. */
export async function createCorridor(formData: FormData) {
  const countryId = String(formData.get('countryId'));
  const originCityId = String(formData.get('originCityId'));
  const destinationCityId = String(formData.get('destinationCityId'));
  const back = `/corridors/nouveau?pays=${countryId}`;
  if (!isUuid(countryId) || !isUuid(originCityId) || !isUuid(destinationCityId)) return failTo('Choisissez une ville de départ et une ville d’arrivée.', back);
  if (sameCity(originCityId, destinationCityId)) return failTo('Le départ et l’arrivée doivent être deux villes différentes.', back);
  const cap = parseFareCap(String(formData.get('maxFareXof') ?? ''));
  if (cap.error) return failTo(cap.error, back);
  let reason = '';
  if (cap.value !== null) {
    try {
      reason = readReason(formData, REASON_RULES.review);
    } catch (e) {
      return failTo((e as Error).message, back);
    }
  }
  const created = await api<CorridorRow>(CFG.corridors(countryId), { method: 'POST', body: { originCityId, destinationCityId } });
  if (!created.ok || !created.data) return done(created, '', back, back);
  if (cap.value !== null) {
    const capped = await api(CFG.corridorFareCap(created.data.id), { method: 'POST', body: { maxFareXof: cap.value, reason } });
    if (!capped.ok) return done(capped, '', `/corridors/${created.data.id}?pays=${countryId}`);
  }
  return done(created, 'Corridor créé, fermé pour le moment : ouvrez-le quand il est prêt.', `/corridors/${created.data.id}?pays=${countryId}`);
}

/** Plafond de prix du corridor ; vide = retirer le plafond. */
export async function setFareCap(formData: FormData) {
  const id = String(formData.get('id'));
  const countryId = String(formData.get('countryId'));
  const back = `/corridors/${id}?pays=${countryId}`;
  if (!isUuid(id)) return failTo('Identifiant de corridor invalide.', '/corridors');
  const cap = parseFareCap(String(formData.get('maxFareXof') ?? ''));
  if (cap.error) return failTo(cap.error, back);
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return failTo((e as Error).message, back);
  }
  const r = await api(CFG.corridorFareCap(id), { method: 'POST', body: { maxFareXof: cap.value, reason } });
  return done(r, cap.value === null ? 'Plafond retiré.' : 'Plafond enregistré.', back);
}

export async function setCorridorStatus(formData: FormData) {
  const id = String(formData.get('id'));
  const countryId = String(formData.get('countryId'));
  const status = String(formData.get('status'));
  const back = `/corridors/${id}?pays=${countryId}`;
  if (!isUuid(id) || (status !== 'ACTIVE' && status !== 'INACTIVE')) return failTo('Demande invalide.', '/corridors');
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return failTo((e as Error).message, back);
  }
  const r = await api(CFG.corridorStatus(id), { method: 'POST', body: { status, reason } });
  return done(r, status === 'ACTIVE' ? 'Corridor ouvert.' : 'Corridor fermé.', back);
}
