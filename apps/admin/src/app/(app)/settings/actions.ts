'use server';

import { api, finish } from '@/lib/api';
import { settingValue } from '@/lib/settings-form';

export async function saveSetting(formData: FormData) {
  const key = String(formData.get('key'));
  let value: unknown;
  try {
    value = settingValue(key, formData);
  } catch (e) {
    return finish({ ok: false, status: 400, data: null, error: (e as Error).message }, '', '/settings');
  }
  const r = await api(`/admin/settings/${encodeURIComponent(key)}`, { method: 'PUT', body: { value } });
  return finish(r, 'Paramètre enregistré.', '/settings');
}
