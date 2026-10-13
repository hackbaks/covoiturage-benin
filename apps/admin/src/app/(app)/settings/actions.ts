'use server';

import { api, finish } from '@/lib/api';
import { readReason, REASON_RULES } from '@/lib/reason';
import { settingValue } from '@/lib/settings-form';

export async function saveSetting(formData: FormData) {
  const key = String(formData.get('key'));
  let value: unknown;
  try {
    value = settingValue(key, formData);
  } catch (e) {
    return finish({ ok: false, status: 400, data: null, error: (e as Error).message }, '', '/settings');
  }
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.review);
  } catch (e) {
    return finish({ ok: false, status: 400, data: null, error: (e as Error).message }, '', '/settings');
  }
  const r = await api(`/admin/settings/${encodeURIComponent(key)}`, { method: 'PUT', body: { value, reason } });
  return finish(r, 'Paramètre enregistré.', '/settings');
}
