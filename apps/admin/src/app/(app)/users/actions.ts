'use server';

import { api, finish } from '@/lib/api';

export async function suspendUser(formData: FormData) {
  const id = String(formData.get('id'));
  const suspended = formData.get('suspended') === 'true';
  const reason = String(formData.get('reason') ?? '').trim();
  const r = await api<{ cancelledTrips: number; cancelledBookings: number }>(`/admin/users/${id}/suspension`, {
    method: 'POST',
    body: { suspended, reason: reason || undefined },
  });
  const text = suspended
    ? `Compte suspendu${r.data ? ` : ${r.data.cancelledTrips} trajet(s) et ${r.data.cancelledBookings} réservation(s) annulé(s)` : ''}.`
    : 'Compte réactivé.';
  return finish(r, text, `/users/${id}`);
}
