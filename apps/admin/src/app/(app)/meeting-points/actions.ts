'use server';

import { api, finish } from '@/lib/api';

export async function createMeetingPoint(formData: FormData) {
  const lat = Number(String(formData.get('lat')).replace(',', '.'));
  const lng = Number(String(formData.get('lng')).replace(',', '.'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return finish({ ok: false, status: 400, data: null, error: 'Coordonnées invalides.' }, '', '/meeting-points');
  }
  const r = await api('/admin/meeting-points', {
    method: 'POST',
    body: { name: String(formData.get('name') ?? '').trim(), zone: String(formData.get('zone') ?? '').trim(), location: { lat, lng } },
  });
  return finish(r, 'Point de rendez-vous ajouté.', '/meeting-points');
}
