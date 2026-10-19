'use server';

import { api, finish } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { REASON_RULES, readReason } from '@/lib/reason';

export async function moderateReview(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Évaluation invalide.' }, '', '/reviews');
  const approve = formData.get('approve') === 'true';
  const r = await api(`/admin/reviews/${id}/moderate`, { method: 'POST', body: { approve } });
  return finish(r, approve ? 'Commentaire approuvé.' : 'Commentaire supprimé.', '/reviews');
}

/** Suppression d'une évaluation abusive ou contestée à raison : le motif est obligatoire et conservé dans le journal d'audit. */
export async function deleteReview(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Évaluation invalide.' }, '', '/reviews');
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return finish({ ok: false, status: 400, data: null, error: (e as Error).message }, '', '/reviews');
  }
  const r = await api(EP.ratingDelete(id), { method: 'DELETE', body: { reason } });
  return finish(r, 'Évaluation supprimée et motif enregistré.', '/reviews');
}
