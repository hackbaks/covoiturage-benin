'use server';

import { redirect } from 'next/navigation';
import { api, finish, setFlash } from '@/lib/api';
import { bilanToQuery, normalizeSuspensionBilan } from '@/lib/stage8-verif-model';
import { EP8 } from '@/lib/stage8-verif-endpoints';

const DECISIONS = ['VERIFIED', 'TO_COMPLETE', 'REJECTED'] as const;

export async function reviewDriver(formData: FormData) {
  const id = String(formData.get('id'));
  const decision = String(formData.get('decision'));
  const note = String(formData.get('note') ?? '').trim();
  if (!(DECISIONS as readonly string[]).includes(decision)) return finish({ ok: false, status: 400, data: null, error: 'Décision invalide.' }, '', `/drivers/${id}`);

  const r = await api(`/admin/drivers/${id}/review`, { method: 'POST', body: { decision, note: note || undefined } });
  return finish(r, decision === 'VERIFIED' ? 'Dossier validé : le conducteur peut publier.' : 'Décision enregistrée et conducteur prévenu.', r.ok ? '/drivers' : `/drivers/${id}`);
}

export async function suspendDriver(formData: FormData) {
  const id = String(formData.get('id'));
  const suspended = formData.get('suspended') === 'true';
  const reason = String(formData.get('reason') ?? '').trim();
  if (suspended && !reason) return finish({ ok: false, status: 400, data: null, error: 'Un motif est obligatoire pour suspendre un conducteur.' }, '', `/drivers/${id}`);
  const r = await api<unknown>(EP8.driverSuspension(id), { method: 'POST', body: { suspended, reason: reason || undefined } });
  if (!r.ok || !suspended) return finish(r, suspended ? 'Conducteur suspendu.' : 'Conducteur réactivé.', `/drivers/${id}`);
  // A14 : le bilan de la suspension s'affiche sur la fiche, juste après l'action.
  const bilan = normalizeSuspensionBilan(r.data);
  await setFlash({ type: 'ok', text: 'Conducteur suspendu.' });
  redirect(bilan ? `/drivers/${id}?${new URLSearchParams(bilanToQuery(bilan))}` : `/drivers/${id}`);
}
