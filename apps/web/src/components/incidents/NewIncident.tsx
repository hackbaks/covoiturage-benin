'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Chips } from '@/components/ui/controls';
import { FilePicker } from '@/components/ui/FilePicker';
import { Banner, Body, H1, Screen } from '@/components/ui/kit';
import type { IncidentCategory, IncidentSeverity } from '@/lib/api-types';
import { createIncident, incidentUploadUrl } from '@/lib/endpoints-pending';
import { errorMessage } from '@/lib/errors';
import { descriptionError, initialCategory, MAX_ATTACHMENTS } from '@/lib/incident-form';
import { INCIDENT_CATEGORIES, INCIDENT_SEVERITIES } from '@/lib/labels';
import { IMAGE_TYPES, isLocalError, uploadFile } from '@/lib/upload';

interface Props {
  bookingId?: string;
  tripId?: string;
  category?: string;
}

/** Signaler un incident depuis un trajet confirmé : catégorie, gravité, description et pièces jointes (jumeau de app/incident/new.tsx). */
export function NewIncident({ bookingId, tripId, category: initial }: Props) {
  const router = useRouter();
  const qc = useQueryClient();
  const [category, setCategory] = useState<IncidentCategory>(initialCategory(initial));
  const [severity, setSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function attach(file: File) {
    setError(null);
    setBusy(true);
    try {
      const key = await uploadFile(file, IMAGE_TYPES, (c) => incidentUploadUrl(c));
      setAttachments((cur) => [...cur, key]);
    } catch (e) {
      setError(isLocalError(e) ? e.message : errorMessage(e, "L'envoi du fichier a échoué."));
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const invalid = descriptionError(description);
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      const incident = await createIncident({ category, severity, description: description.trim(), bookingId, tripId, attachments: attachments.length ? attachments : undefined });
      void qc.invalidateQueries({ queryKey: ['incidents'] });
      router.replace(`/app/incidents/${incident.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <H1>Signaler un incident</H1>
      <Banner tone="warn">En cas de danger immédiat, appelle toi-même les secours : ce formulaire n’envoie pas d’aide sur place.</Banner>
      <form className="ui-screen" onSubmit={(e) => void submit(e)}>
        <Body>Catégorie</Body>
        <Chips options={INCIDENT_CATEGORIES} value={category} onChange={setCategory} label="Catégorie" />
        <Body>Gravité</Body>
        <Chips options={INCIDENT_SEVERITIES} value={severity} onChange={setSeverity} label="Gravité" />
        <div className="ui-field">
          <label htmlFor="incident-description" className="ui-field__label">
            Description
          </label>
          <textarea id="incident-description" className="ui-input" rows={5} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} aria-describedby="incident-description-hint" />
          <p id="incident-description-hint" className="ui-field__hint">
            Explique ce qui s’est passé, avec des faits (lieu, heure, personnes).
          </p>
        </div>
        <Body>Pièces jointes (facultatif, {MAX_ATTACHMENTS} au plus)</Body>
        {attachments.length > 0 ? (
          <Body muted small>
            {attachments.length} photo(s) ajoutée(s)
          </Body>
        ) : null}
        {attachments.length < MAX_ATTACHMENTS ? (
          <>
            <FilePicker title="Prendre une photo" accept="image/jpeg,image/png" capture loading={busy} onPick={(f) => void attach(f)} />
            <FilePicker title="Choisir une image" accept="image/jpeg,image/png" loading={busy} onPick={(f) => void attach(f)} />
          </>
        ) : null}
        {error ? <Banner>{error}</Banner> : null}
        <Button title="Envoyer le signalement" type="submit" loading={busy} />
      </form>
    </Screen>
  );
}
