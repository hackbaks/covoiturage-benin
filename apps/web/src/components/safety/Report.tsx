'use client';

import { useState, type FormEvent } from 'react';
import { Confirm } from '@/components/ui/Confirm';
import { Button, ButtonLink, Chips } from '@/components/ui/controls';
import { Banner, Body, H1, Screen } from '@/components/ui/kit';
import { blockUser, createReport } from '@/lib/endpoints';
import { errorMessage } from '@/lib/errors';
import { REPORT_REASONS, reportBody, type ReportContext } from '@/lib/report';

/** Signaler une personne (jumeau de app/report.tsx), avec la possibilité de la bloquer. */
export function Report(ctx: ReportContext) {
  const [reason, setReason] = useState('SAFETY');
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [blocked, setBlocked] = useState<number | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createReport(reportBody(reason, details, ctx));
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function block() {
    if (!ctx.targetId) return;
    setBusy(true);
    try {
      const r = await blockUser(ctx.targetId);
      setConfirmBlock(false);
      setBlocked(r.cancelledBookings);
    } catch (err) {
      setConfirmBlock(false);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const blockDialog = ctx.targetId ? (
    <Confirm open={confirmBlock} title="Bloquer cette personne ?" confirmLabel="Bloquer" danger busy={busy} onConfirm={() => void block()} onCancel={() => setConfirmBlock(false)}>
      Vos réservations à venir ensemble seront annulées et vous ne pourrez plus échanger. La personne n’est pas prévenue du blocage.
    </Confirm>
  ) : null;

  if (blocked !== null) {
    return (
      <Screen>
        <H1>Personne bloquée</H1>
        <Banner tone="good">{blocked ? `${blocked} réservation(s) annulée(s).` : 'Terminé.'}</Banner>
        <ButtonLink href="/app/bloques" title="Voir les personnes bloquées" variant="secondary" />
        <ButtonLink href="/app" title="Retour à l’accueil" />
      </Screen>
    );
  }

  if (sent) {
    return (
      <Screen>
        <H1>Signalement envoyé</H1>
        <Body>Merci. L’équipe de modération va l’examiner. Si tu es en danger, appelle les secours.</Body>
        {error ? <Banner>{error}</Banner> : null}
        {ctx.targetId ? <Button title="Bloquer cette personne" variant="danger" onClick={() => setConfirmBlock(true)} /> : null}
        <ButtonLink href="/app" title="Fermer" variant="secondary" />
        {blockDialog}
      </Screen>
    );
  }

  return (
    <Screen>
      <H1>Que s’est-il passé ?</H1>
      <form className="ui-screen" onSubmit={(e) => void submit(e)}>
        <Chips options={REPORT_REASONS} value={reason} onChange={setReason} label="Motif" />
        <div className="ui-field">
          <label htmlFor="report-details" className="ui-field__label">
            Détails (facultatif)
          </label>
          <textarea id="report-details" className="ui-input" rows={5} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} aria-describedby="report-details-hint" />
          <p id="report-details-hint" className="ui-field__hint">
            Explique ce qui s’est passé, avec des faits.
          </p>
        </div>
        {error ? <Banner>{error}</Banner> : null}
        <Button title="Envoyer le signalement" type="submit" loading={busy} />
      </form>
      {ctx.targetId ? <Button title="Bloquer cette personne" variant="danger" onClick={() => setConfirmBlock(true)} /> : null}
      {blockDialog}
    </Screen>
  );
}
