'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CONSENT_OPEN_EVENT, consentCookie, readConsent, type ConsentChoice } from '@/lib/consent';

/**
 * Bandeau de choix sur les cookies : « Tout refuser » et « Tout accepter » ont le même poids visuel (pas de choix mis en avant).
 * Il ne bloque pas la page. Aujourd'hui seuls des cookies indispensables existent ; le choix ne concerne que les cookies facultatifs
 * qui pourraient être ajoutés plus tard (voir lib/consent.ts).
 */
export function CookieBanner() {
  const [open, setOpen] = useState(false);
  const firstButton = useRef<HTMLButtonElement>(null);
  const reopened = useRef(false);

  useEffect(() => {
    setOpen(readConsent(document.cookie) === null);
    const reopen = () => {
      reopened.current = true;
      setOpen(true);
    };
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, []);

  useEffect(() => {
    // Rouvert à la demande de l'utilisateur : on place le focus dedans (clavier et lecteurs d'écran).
    if (open && reopened.current) firstButton.current?.focus();
  }, [open]);

  const choose = useCallback((choice: ConsentChoice) => {
    document.cookie = consentCookie(choice, new Date(), window.location.protocol === 'https:');
    reopened.current = false;
    setOpen(false);
  }, []);

  if (!open) return null;
  return (
    <section className="cookie-banner" role="region" aria-labelledby="cookie-banner-title">
      <h2 id="cookie-banner-title" className="cookie-banner__title">
        Cookies
      </h2>
      <p className="cookie-banner__text">
        Nous utilisons uniquement des cookies indispensables (connexion, sécurité). Nous n’installons aucun cookie publicitaire ni de mesure d’audience.
        Votre choix s’appliquera aux cookies facultatifs que nous pourrions ajouter plus tard.{' '}
        <Link href="/cookies">Politique de cookies</Link>
      </p>
      <div className="cookie-banner__actions">
        <button ref={firstButton} type="button" className="btn" onClick={() => choose('refused')}>
          Tout refuser
        </button>
        <button type="button" className="btn" onClick={() => choose('accepted')}>
          Tout accepter
        </button>
      </div>
    </section>
  );
}

/** Lien du pied de page pour rouvrir le bandeau et changer de choix à tout moment. */
export function ManageCookiesButton() {
  return (
    <button type="button" className="footer-linkbutton" onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}>
      Gérer mes cookies
    </button>
  );
}
