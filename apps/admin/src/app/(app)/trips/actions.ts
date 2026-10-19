'use server';

import { api, finish } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';

export async function cancelTrip(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Trajet invalide.' }, '', '/trips');
  const reason = String(formData.get('reason') ?? '').trim();
  if (!reason) return finish({ ok: false, status: 400, data: null, error: "Un motif est obligatoire." }, '', `/trips/${id}`);
  const r = await api<{ notified: number }>(`/admin/trips/${id}/cancel`, { method: 'POST', body: { reason } });
  return finish(r, `Trajet annulé${r.data ? ` : ${r.data.notified} passager(s) prévenu(s)` : ''}.`, `/trips/${id}`);
}
