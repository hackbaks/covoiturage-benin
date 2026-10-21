'use server';

import { api } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';
import { readReason, REASON_RULES } from '@/lib/reason';
import { CFG, type DocumentPolicyBody } from '@/lib/stage8-config-api';
import { buildDocumentPolicy, DRIVER_DOC_TYPES, parsePreview, validateDocumentPolicy, VEHICLE_DOC_TYPES, type PreviewState } from '@/lib/stage8-config-logic';
import { done, failTo } from '@/lib/stage8-config-server';

/** Publie une nouvelle version des pièces exigées (réglage `drivers.documents`). */
export async function publishDocuments(formData: FormData) {
  const countryId = String(formData.get('countryId'));
  const back = `/pieces-exigees?pays=${countryId}`;
  if (!isUuid(countryId)) return failTo('Identifiant de pays invalide.', '/pieces-exigees');
  const current = Number(formData.get('version'));
  const policy = buildDocumentPolicy(Number.isInteger(current) && current >= 0 ? current : 0, formData);
  const error = validateDocumentPolicy(policy);
  if (error) return failTo(error, back);
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return failTo((e as Error).message, back);
  }
  const r = await api(CFG.countrySetting(countryId, 'drivers.documents'), { method: 'PUT', body: { value: policy, reason } });
  return done(r, `Version ${policy.version} des pièces exigées publiée.`, back);
}

const clean = (list: unknown, allowed: readonly string[]): string[] =>
  (Array.isArray(list) ? list : []).map(String).filter((v, i, all) => allowed.includes(v) && all.indexOf(v) === i);

/** Compte, sans rien écrire, les conducteurs et véhicules qu'une politique de pièces bloquerait (SUPER_ADMIN). */
export async function previewDocuments(countryId: string, body: DocumentPolicyBody): Promise<PreviewState> {
  if (!isUuid(countryId)) return { status: 'error', message: 'Identifiant de pays invalide.' };
  const driver = clean(body.driver, DRIVER_DOC_TYPES);
  const vehicle = clean(body.vehicle, VEHICLE_DOC_TYPES);
  const expiryRequired = clean(body.expiryRequired, [...driver, ...vehicle]);
  const r = await api(CFG.documentRequirementsPreview(countryId), { method: 'POST', body: { driver, vehicle, expiryRequired } });
  if (!r.ok) return { status: 'error', message: r.error ?? 'Le calcul a échoué.' };
  const counts = parsePreview(r.data);
  return counts ? { status: 'ok', ...counts } : { status: 'error', message: 'Réponse du calcul illisible.' };
}
