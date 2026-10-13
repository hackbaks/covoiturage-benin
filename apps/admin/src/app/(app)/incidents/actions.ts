'use server';

import { api, finish } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { isIncidentAction } from '@/lib/incidents';
import { readReason, REASON_RULES, validateReason } from '@/lib/reason';

const bad = (error: string, to: string) => finish({ ok: false, status: 400, data: null, error }, '', to);

export async function sendIncidentMessage(formData: FormData) {
  const id = String(formData.get('id'));
  const to = `/incidents/${id}`;
  if (!isUuid(id)) return bad('Incident invalide.', '/incidents');
  const message = String(formData.get('message') ?? '').trim();
  const problem = validateReason(message, { min: 2, max: 1000 });
  if (problem) return bad(problem.replace('motif', 'message'), to);
  const internal = formData.get('internal') === 'on';
  const r = await api(EP.incidentMessage(id), { method: 'POST', body: { message, internal } });
  return finish(r, internal ? 'Note interne ajoutée.' : 'Message envoyé aux parties concernées.', to);
}

export async function takeIncident(formData: FormData) {
  const id = String(formData.get('id'));
  if (!isUuid(id)) return bad('Incident invalide.', '/incidents');
  const status = String(formData.get('status'));
  const r = await api(EP.incident(id), { method: 'PUT', body: { status } });
  return finish(r, 'Statut de l’incident mis à jour.', `/incidents/${id}`);
}

export async function escalateIncident(formData: FormData) {
  const id = String(formData.get('id'));
  const to = `/incidents/${id}`;
  if (!isUuid(id)) return bad('Incident invalide.', '/incidents');
  let reason: string;
  try {
    reason = readReason(formData);
  } catch (e) {
    return bad((e as Error).message, to);
  }
  const r = await api(EP.incident(id), { method: 'PUT', body: { status: 'IN_REVIEW', escalated: true, escalationReason: reason } });
  return finish(r, 'Incident escaladé et enregistré.', to);
}

export async function resolveIncident(formData: FormData) {
  const id = String(formData.get('id'));
  const to = `/incidents/${id}`;
  if (!isUuid(id)) return bad('Incident invalide.', '/incidents');
  let resolution: string;
  try {
    resolution = readReason(formData, REASON_RULES.default, 'reason');
  } catch (e) {
    return bad((e as Error).message, to);
  }
  const action = String(formData.get('action') ?? 'NONE');
  if (!isIncidentAction(action)) return bad('Mesure prise inconnue.', to);
  const r = await api(EP.incidentResolve(id), { method: 'POST', body: { resolution, action } });
  return finish(r, 'Incident résolu : la résolution est documentée.', '/incidents');
}
