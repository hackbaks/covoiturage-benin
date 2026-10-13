'use server';

import { api, finish } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { validateSend } from '@/lib/ops';

export async function sendNotification(formData: FormData) {
  const input = {
    userId: String(formData.get('userId') ?? '').trim(),
    channel: String(formData.get('channel') ?? ''),
    title: String(formData.get('title') ?? ''),
    body: String(formData.get('body') ?? ''),
  };
  const errors = validateSend(input);
  if (errors.length) return finish({ ok: false, status: 400, data: null, error: errors.join(' ') }, '', '/notifications');
  const r = await api(EP.notificationSend, {
    method: 'POST',
    body: { userId: input.userId, channel: input.channel, title: input.title.trim(), body: input.body.trim() },
  });
  return finish(r, 'Notification envoyée. L’envoi est enregistré dans le journal d’audit.', '/notifications');
}
