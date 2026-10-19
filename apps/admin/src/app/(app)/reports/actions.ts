'use server';

import { api, finish } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';

const STATUSES = ['IN_REVIEW', 'RESOLVED', 'DISMISSED'];

export async function resolveReport(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return finish({ ok: false, status: 400, data: null, error: 'Signalement invalide.' }, '', '/reports');
  const status = String(formData.get('status'));
  const resolution = String(formData.get('resolution') ?? '').trim();
  const suspendTarget = formData.get('suspendTarget') === 'on';
  if (!STATUSES.includes(status)) return finish({ ok: false, status: 400, data: null, error: 'Décision invalide.' }, '', `/reports/${id}`);

  const r = await api(`/admin/reports/${id}/resolve`, { method: 'POST', body: { status, resolution: resolution || undefined, suspendTarget: suspendTarget || undefined } });
  return finish(r, suspendTarget ? 'Signalement traité et personne visée suspendue.' : 'Signalement mis à jour.', r.ok && status !== 'IN_REVIEW' ? '/reports' : `/reports/${id}`);
}
