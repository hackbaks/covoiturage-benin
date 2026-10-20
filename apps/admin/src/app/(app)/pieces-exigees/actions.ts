'use server';

import { api } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';
import { readReason, REASON_RULES } from '@/lib/reason';
import { CFG } from '@/lib/stage8-config-api';
import { buildDocumentPolicy, validateDocumentPolicy } from '@/lib/stage8-config-logic';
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
