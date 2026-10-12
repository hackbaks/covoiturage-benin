'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { API_URL } from '@/lib/api-url';
import { errorMessage } from '@/lib/errors';
import { setFlash } from '@/lib/api';
import { forwardedHeaders } from '@/lib/client-ip';
import { ACCESS_COOKIE, ACCESS_MAX_AGE, LOGIN_PHONE_COOKIE, REFRESH_COOKIE, REFRESH_MAX_AGE, cookieOptions, isTokenPair } from '@/lib/session';

const E164 = /^\+[1-9]\d{7,14}$/;

async function post(path: string, body: unknown, token?: string) {
  // Les limites de débit de l'API doivent viser le visiteur, pas ce serveur (voir lib/client-ip.ts).
  const visitor = forwardedHeaders(await headers());
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...visitor, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  const data = res ? await res.json().catch(() => null) : null;
  return { ok: !!res?.ok, status: res?.status ?? 503, data };
}

/** Étape 1 : envoi du code par SMS. */
export async function requestCode(formData: FormData) {
  const phone = String(formData.get('phone') ?? '').replace(/\s/g, '');
  if (!E164.test(phone)) {
    await setFlash({ type: 'err', text: 'Numéro invalide. Utilisez le format international, par exemple +22901XXXXXXXX.' });
    redirect('/login');
  }
  const r = await post('/auth/otp/request', { phone });
  if (!r.ok) {
    await setFlash({ type: 'err', text: errorMessage(r.status, r.data) });
    redirect('/login');
  }
  (await cookies()).set(LOGIN_PHONE_COOKIE, phone, { ...cookieOptions(300), maxAge: 300 });
  redirect('/login');
}

/** Étape 2 : vérification du code, puis contrôle que le compte est bien un compte d'administration. */
export async function verifyCode(formData: FormData) {
  const jar = await cookies();
  const phone = jar.get(LOGIN_PHONE_COOKIE)?.value;
  const code = String(formData.get('code') ?? '').replace(/\s/g, '');
  if (!phone) redirect('/login');
  if (!/^\d{6}$/.test(code)) {
    await setFlash({ type: 'err', text: 'Le code comporte 6 chiffres.' });
    redirect('/login');
  }

  const r = await post('/auth/otp/verify', { phone, code, deviceInfo: 'back-office' });
  if (!r.ok || !isTokenPair(r.data)) {
    await setFlash({ type: 'err', text: r.status === 401 ? 'Code invalide ou expiré.' : errorMessage(r.status, r.data) });
    redirect('/login');
  }
  const tokens = r.data;

  // Le compte doit être administrateur : sinon on ferme aussitôt la session ouverte pour rien.
  const me = await fetch(`${API_URL}/admin/me`, { headers: { Authorization: `Bearer ${tokens.accessToken}` }, cache: 'no-store' }).catch(() => null);
  if (!me?.ok) {
    await post('/auth/logout', { refreshToken: tokens.refreshToken });
    jar.delete(LOGIN_PHONE_COOKIE);
    await setFlash({ type: 'err', text: "Ce compte n'a pas accès au back-office." });
    redirect('/login');
  }

  jar.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(ACCESS_MAX_AGE));
  jar.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(REFRESH_MAX_AGE));
  jar.delete(LOGIN_PHONE_COOKIE);
  redirect('/');
}

/** Retour à la saisie du numéro. */
export async function changeNumber() {
  (await cookies()).delete(LOGIN_PHONE_COOKIE);
  redirect('/login');
}
