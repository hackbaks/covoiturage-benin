'use server';

import { api, finish } from '@/lib/api';

export async function handleEmergency(formData: FormData) {
  const id = String(formData.get('id'));
  const note = String(formData.get('note') ?? '').trim();
  const r = await api(`/admin/emergencies/${id}/handle`, { method: 'POST', body: { note: note || undefined } });
  return finish(r, 'Alerte clôturée.', '/emergencies');
}
