'use server';

import { api } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';
import { readReason, REASON_RULES } from '@/lib/reason';
import { CFG } from '@/lib/stage8-config-api';
import { countrySettingValue, findCountrySetting } from '@/lib/stage8-config-logic';
import { done, failTo } from '@/lib/stage8-config-server';

function target(formData: FormData) {
  const countryId = String(formData.get('countryId'));
  const key = String(formData.get('key'));
  const def = findCountrySetting(key);
  const section = def?.section ?? 'prix';
  return { countryId, key, def, back: `/reglages-pays?pays=${countryId}&section=${section}` };
}

export async function saveCountrySetting(formData: FormData) {
  const { countryId, key, def, back } = target(formData);
  if (!isUuid(countryId) || !def) return failTo('Réglage inconnu.', '/reglages-pays');
  let value: unknown;
  let reason: string;
  try {
    value = countrySettingValue(key, formData);
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return failTo((e as Error).message, back);
  }
  const r = await api(CFG.countrySetting(countryId, key), { method: 'PUT', body: { value, reason } });
  return done(r, `${def.label} : réglage enregistré pour ce pays.`, back);
}

/** Supprime le réglage propre au pays : la valeur par défaut s'applique de nouveau. */
export async function clearCountrySetting(formData: FormData) {
  const { countryId, key, def, back } = target(formData);
  if (!isUuid(countryId) || !def) return failTo('Réglage inconnu.', '/reglages-pays');
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return failTo((e as Error).message, back);
  }
  const r = await api(CFG.countrySetting(countryId, key), { method: 'DELETE', query: { reason } });
  return done(r, `${def.label} : retour à la valeur par défaut.`, back);
}
