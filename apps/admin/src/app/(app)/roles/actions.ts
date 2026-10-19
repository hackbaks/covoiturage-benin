'use server';

import { api, finish } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';

const ROLES = ['SUPER_ADMIN', 'SUPPORT', 'VERIFICATION', 'MODERATION', 'FINANCE'];

/** Retrouve la personne par son numéro exact (la recherche de l'API est approximative). */
export async function grantRole(formData: FormData) {
  const phone = String(formData.get('phone') ?? '').replace(/\s/g, '');
  const role = String(formData.get('role'));
  if (!ROLES.includes(role)) return finish({ ok: false, status: 400, data: null, error: 'Rôle invalide.' }, '', '/roles');

  const found = await api<{ items: { id: string; phone: string }[] }>('/admin/users', { query: { search: phone, take: 10 } });
  const user = found.data?.items.find((u) => u.phone === phone);
  if (!user) return finish({ ok: false, status: 404, data: null, error: 'Aucun compte avec ce numéro.' }, '', '/roles');

  const r = await api('/admin/roles', { method: 'POST', body: { userId: user.id, role } });
  return finish(r, 'Rôle attribué.', '/roles');
}

export async function revokeRole(formData: FormData) {
  const userId = String(formData.get('userId'));
  if (!isUuid(userId)) return finish({ ok: false, status: 400, data: null, error: 'Compte invalide.' }, '', '/roles');
  const r = await api(`/admin/roles/${userId}`, { method: 'DELETE' });
  return finish(r, 'Rôle retiré.', '/roles');
}
