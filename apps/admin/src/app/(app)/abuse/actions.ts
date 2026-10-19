'use server';

import { api, finish } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';

export async function resolveFlag(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Signalement invalide.' }, '', '/abuse');
  const status = String(formData.get('status'));
  const note = String(formData.get('note') ?? '').trim();
  if (status !== 'DISMISSED' && status !== 'ACTIONED') return finish({ ok: false, status: 400, data: null, error: 'Décision invalide.' }, '', '/abuse');
  const r = await api(`/admin/abuse-flags/${id}/resolve`, { method: 'POST', body: { status, note: note || undefined } });
  return finish(r, 'Décision enregistrée.', '/abuse');
}
