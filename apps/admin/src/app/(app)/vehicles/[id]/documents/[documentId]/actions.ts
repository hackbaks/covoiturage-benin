'use server';

import { api, finish } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';
import { EP8 } from '@/lib/stage8-verif-endpoints';
import { dayToExpiryIso, validateDecision, type ReviewDecision } from '@/lib/stage8-verif-model';

const DONE: Record<ReviewDecision, string> = {
  VERIFIED: 'Pièce validée.',
  REJECTED: 'Pièce refusée : le conducteur est prévenu avec le motif.',
  TO_COMPLETE: 'Complément demandé : le conducteur est prévenu avec le motif.',
};

/** Décision sur une pièce d'un véhicule : `POST /admin/vehicles/:id/documents/:documentId/review` (decision, note, expiresAt). */
export async function reviewVehicleDocument(formData: FormData) {
  const vehicleId = String(formData.get('vehicleId'));
  const documentId = String(formData.get('documentId'));
  const back = `/vehicles/${vehicleId}/documents/${documentId}`;
  if (!isUuid(vehicleId) || !isUuid(documentId)) return finish({ ok: false, status: 400, data: null, error: 'Pièce invalide.' }, '', '/documents/pending');

  const decision = String(formData.get('decision'));
  const note = String(formData.get('note') ?? '').trim();
  const problem = validateDecision(decision, note);
  if (problem) return finish({ ok: false, status: 400, data: null, error: problem }, '', back);

  const day = String(formData.get('expiresAt') ?? '').trim();
  const expiresAt = day ? dayToExpiryIso(day) : null;
  if (day && !expiresAt) return finish({ ok: false, status: 400, data: null, error: 'La date d’expiration est invalide.' }, '', back);

  const r = await api(EP8.vehicleDocumentReview(vehicleId, documentId), {
    method: 'POST',
    body: { decision, ...(note ? { note } : {}), ...(expiresAt ? { expiresAt } : {}) },
  });
  return finish(r, DONE[decision as ReviewDecision], back);
}
