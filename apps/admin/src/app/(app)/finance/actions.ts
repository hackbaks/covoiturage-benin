'use server';

import { api, finish } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import {
  commissionFromForm, payoutDelayFromForm, tiersFromForm, validateCancellationPolicy, validateCommissionPolicy, validatePayoutDelay,
} from '@/lib/money';
import { REASON_RULES, readReason } from '@/lib/reason';
import { parseEffectiveFrom } from '@/lib/stage8-config-logic';

/** Motif (obligatoire) et date d'effet (facultative) d'une nouvelle version de règles financières. */
function versionMeta(formData: FormData): { reason: string; effectiveFrom?: string } {
  const reason = readReason(formData, REASON_RULES.review);
  const when = parseEffectiveFrom(String(formData.get('effectiveFrom') ?? ''));
  if (when.error) throw new Error(when.error);
  return { reason, ...(when.iso ? { effectiveFrom: when.iso } : {}) };
}

const fail = (error: string, to: string) => finish({ ok: false, status: 400, data: null, error }, '', to);

export async function refundPayment(formData: FormData) {
  const id = String(formData.get('id'));
  const to = `/finance/payments/${id}`;
  if (!isUuid(id)) return fail('Identifiant de paiement invalide.', '/finance/payments');
  let reason: string;
  try {
    reason = readReason(formData, REASON_RULES.refund);
  } catch (e) {
    return fail((e as Error).message, to);
  }
  const raw = String(formData.get('amountXof') ?? '').trim();
  const amountXof = raw ? Number(raw) : undefined;
  if (amountXof !== undefined && (!Number.isInteger(amountXof) || amountXof < 1)) return fail('Le montant est un nombre entier de FCFA, au moins 1.', to);
  const r = await api(EP.paymentRefund(id), { method: 'POST', body: { reason, ...(amountXof ? { amountXof } : {}) } });
  return finish(r, 'Remboursement mis en file : il sera versé au passager.', to);
}

export async function freezePayout(formData: FormData) {
  const id = String(formData.get('paymentId'));
  const to = `/finance/payments/${id}`;
  if (!isUuid(id)) return fail('Identifiant de paiement invalide.', '/finance/disputes');
  let reason: string;
  try {
    reason = readReason(formData);
  } catch (e) {
    return fail((e as Error).message, to);
  }
  const r = await api(EP.disputeFreeze(id), { method: 'POST', body: { reason } });
  return finish(r, 'Fonds ou reversement gelés jusqu’à décision.', to);
}

export async function releaseDispute(formData: FormData) {
  const id = String(formData.get('paymentId'));
  const to = `/finance/payments/${id}`;
  if (!isUuid(id)) return fail('Identifiant de paiement invalide.', '/finance/disputes');
  const r = await api(EP.disputeRelease(id), { method: 'POST' });
  return finish(r, 'Litige levé en faveur du conducteur.', to);
}

export async function saveCommission(formData: FormData) {
  const policy = commissionFromForm(formData);
  const error = validateCommissionPolicy(policy);
  if (error) return fail(error, '/finance/settings');
  let meta;
  try {
    meta = versionMeta(formData);
  } catch (e) {
    return fail((e as Error).message, '/finance/settings');
  }
  const r = await api(EP.setCommission, { method: 'PUT', body: { ...policy, ...meta } });
  return finish(r, 'Nouvelle version de la commission enregistrée : elle s’applique aux nouvelles réservations, les existantes gardent leurs règles.', r.ok ? '/finance/commission/versions' : '/finance/settings');
}

export async function saveCancellation(formData: FormData) {
  let tiers;
  try {
    tiers = tiersFromForm(formData);
  } catch (e) {
    return fail((e as Error).message, '/finance/settings');
  }
  const error = validateCancellationPolicy({ tiers });
  if (error) return fail(error, '/finance/settings');
  let meta;
  try {
    meta = versionMeta(formData);
  } catch (e) {
    return fail((e as Error).message, '/finance/settings');
  }
  const r = await api(EP.setCancellation, { method: 'PUT', body: { tiers, ...meta } });
  return finish(r, 'Nouvelle version de la politique d’annulation enregistrée : les réservations existantes gardent leurs règles.', r.ok ? '/finance/annulation/versions' : '/finance/settings');
}

export async function savePayoutSchedule(formData: FormData) {
  const delayHours = payoutDelayFromForm(formData);
  const error = validatePayoutDelay(delayHours);
  if (error) return fail(error, '/finance/payouts');
  const r = await api(EP.payoutSchedule, { method: 'POST', body: { delayHours } });
  return finish(r, 'Calendrier de reversement enregistré.', '/finance/payouts');
}
