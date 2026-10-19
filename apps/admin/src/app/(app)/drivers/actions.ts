'use server';

import { api, finish } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';

const DECISIONS = ['VERIFIED', 'TO_COMPLETE', 'REJECTED'] as const;

export async function reviewDriver(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Dossier invalide.' }, '', '/drivers');
  const decision = String(formData.get('decision'));
  const note = String(formData.get('note') ?? '').trim();
  if (!(DECISIONS as readonly string[]).includes(decision)) return finish({ ok: false, status: 400, data: null, error: 'Décision invalide.' }, '', `/drivers/${id}`);

  const r = await api(`/admin/drivers/${id}/review`, { method: 'POST', body: { decision, note: note || undefined } });
  return finish(r, decision === 'VERIFIED' ? 'Dossier validé : le conducteur peut publier.' : 'Décision enregistrée et conducteur prévenu.', r.ok ? '/drivers' : `/drivers/${id}`);
}

export async function suspendDriver(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Dossier invalide.' }, '', '/drivers');
  const suspended = formData.get('suspended') === 'true';
  const reason = String(formData.get('reason') ?? '').trim();
  const r = await api(`/admin/drivers/${id}/suspension`, { method: 'POST', body: { suspended, reason: reason || undefined } });
  return finish(r, suspended ? 'Conducteur suspendu.' : 'Conducteur réactivé.', `/drivers/${id}`);
}
