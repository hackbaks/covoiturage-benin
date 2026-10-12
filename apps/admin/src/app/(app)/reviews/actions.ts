'use server';

import { api, finish } from '@/lib/api';

export async function moderateReview(formData: FormData) {
  const id = String(formData.get('id'));
  const approve = formData.get('approve') === 'true';
  const r = await api(`/admin/reviews/${id}/moderate`, { method: 'POST', body: { approve } });
  return finish(r, approve ? 'Commentaire approuvé.' : 'Commentaire supprimé.', '/reviews');
}
