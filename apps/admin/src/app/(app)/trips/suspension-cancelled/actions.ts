'use server';

import { api, finish } from '@/lib/api';
import { EP8 } from '@/lib/stage8-verif-endpoints';
import { asRefundRetry, refundRetryMessage, safeBack } from '@/lib/stage8-verif-model';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A13 : reprend les remboursements en échec d'un trajet annulé par suspension (l'API contrôle rôle et état du trajet). */
export async function retryRefunds(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  const back = safeBack(formData.get('back'));
  if (!UUID.test(id)) return finish({ ok: false, status: 400, data: null, error: 'Trajet invalide.' }, '', back);
  const r = await api<unknown>(EP8.tripRefundsRetry(id), { method: 'POST' });
  const parsed = r.ok ? asRefundRetry(r.data) : null;
  if (r.ok && !parsed) return finish({ ok: false, status: 502, data: null, error: 'Réponse inattendue du serveur : vérifiez la liste avant de recommencer.' }, '', back);
  return finish(r, parsed ? refundRetryMessage(parsed) : '', back);
}
