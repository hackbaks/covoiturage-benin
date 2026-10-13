'use server';

import { api, finish } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { readReason } from '@/lib/reason';

export async function approveIdentity(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Dossier invalide.' }, '', '/identity');
  const r = await api(EP.identityApprove(id), { method: 'POST' });
  return finish(r, 'Identité vérifiée : la personne est prévenue et son badge est affiché.', '/identity');
}

export async function rejectIdentity(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Dossier invalide.' }, '', '/identity');
  let reason: string;
  try {
    reason = readReason(formData);
  } catch (e) {
    return finish({ ok: false, status: 400, data: null, error: (e as Error).message }, '', `/identity/${id}`);
  }
  const r = await api(EP.identityReject(id), { method: 'POST', body: { reason } });
  return finish(r, 'Dossier refusé : le motif a été transmis et le document sera purgé après le délai de conservation.', '/identity');
}
