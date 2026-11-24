'use client';

import { useState, type FormEvent } from 'react';
import { CONTACT_TOPICS, contactError } from '@/lib/contact';

/** Formulaire de contact : validation locale, envoi au serveur du site, résultat annoncé (aria-live). Un champ piège invisible écarte les robots. */
export function ContactForm() {
  const [state, setState] = useState<{ kind: 'idle' | 'sending' | 'sent' | 'error'; message?: string }>({ kind: 'idle' });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const invalid = contactError({ name: data.name ?? '', contact: data.contact ?? '', topic: data.topic ?? '', message: data.message ?? '' });
    if (invalid) return setState({ kind: 'error', message: invalid });
    setState({ kind: 'sending' });
    try {
      const res = await fetch('/contact/envoyer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      if (res.ok) {
        form.reset();
        return setState({ kind: 'sent' });
      }
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      setState({ kind: 'error', message: body?.message ?? 'L’envoi a échoué. Réessayez dans un instant.' });
    } catch {
      setState({ kind: 'error', message: 'Connexion impossible. Vérifiez votre réseau puis réessayez.' });
    }
  }

  return (
    <form className="form-stack" aria-describedby="contact-delai" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="contact-nom">Nom</label>
        <input id="contact-nom" name="name" type="text" autoComplete="name" required maxLength={80} />
      </div>
      <div className="field">
        <label htmlFor="contact-moyen">Adresse e-mail ou téléphone</label>
        <input id="contact-moyen" name="contact" type="text" autoComplete="email" required maxLength={120} />
      </div>
      <div className="field">
        <label htmlFor="contact-sujet">Sujet</label>
        <select id="contact-sujet" name="topic" defaultValue="question">
          {CONTACT_TOPICS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="contact-message">Message</label>
        <textarea id="contact-message" name="message" required minLength={10} maxLength={2000} />
      </div>
      {/* Champ piège : hors de la vue, hors du clavier et des lecteurs d'écran ; une personne ne le remplit jamais. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', height: 0, overflow: 'hidden' }}>
        <label htmlFor="contact-site">Ne pas remplir</label>
        <input id="contact-site" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div role="status" aria-live="polite">
        {state.kind === 'sent' ? <p className="form-success">Merci, votre message est envoyé. Nous vous répondons dès que possible.</p> : null}
        {state.kind === 'error' ? <p role="alert" className="field-error">{state.message}</p> : null}
      </div>
      <div>
        <button type="submit" className="btn btn--primary" disabled={state.kind === 'sending'} aria-busy={state.kind === 'sending'}>
          {state.kind === 'sending' ? 'Envoi…' : 'Envoyer'}
        </button>
      </div>
    </form>
  );
}
