'use server';

import { api, finish } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { readReason } from '@/lib/reason';

export async function approveVehicle(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Véhicule invalide.' }, '', '/vehicles');
  const r = await api(EP.vehicleVerify(id), { method: 'POST', body: { decision: 'approve' } });
  return finish(r, 'Véhicule vérifié : le badge apparaît sur les trajets.', '/vehicles');
}

export async function rejectVehicle(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Véhicule invalide.' }, '', '/vehicles');
  let reason: string;
  try {
    reason = readReason(formData);
  } catch (e) {
    return finish({ ok: false, status: 400, data: null, error: (e as Error).message }, '', `/vehicles/${id}`);
  }
  const r = await api(EP.vehicleVerify(id), { method: 'POST', body: { decision: 'reject', reason } });
  return finish(r, 'Véhicule refusé : le conducteur est prévenu avec le motif.', '/vehicles');
}
