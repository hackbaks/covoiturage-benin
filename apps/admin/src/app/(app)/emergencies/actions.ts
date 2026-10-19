'use server';

import { api, finish } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';

export async function handleEmergency(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Alerte invalide.' }, '', '/emergencies');
  const note = String(formData.get('note') ?? '').trim();
  const r = await api(`/admin/emergencies/${id}/handle`, { method: 'POST', body: { note: note || undefined } });
  return finish(r, 'Alerte clôturée.', '/emergencies');
}
