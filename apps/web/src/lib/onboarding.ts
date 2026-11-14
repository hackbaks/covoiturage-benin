import type { LegalText } from './api-types';
import type { ProfileValues } from './profile';
import { profileBody, type ProfileCheck } from './profile';

/** Textes à accepter pour devenir membre (la charte du conducteur s'accepte au moment de devenir conducteur). */
export const REQUIRED_DOCUMENTS = ['TERMS', 'PRIVACY'] as const;

export type OnboardingCheck = { ok: true; body: Extract<ProfileCheck, { ok: true }>['body']; texts: LegalText[] } | { ok: false; error: string };

/** Mêmes contrôles et mêmes messages que l'écran « Fais connaissance » du mobile. */
export function checkOnboarding(values: ProfileValues, consent: boolean, texts: LegalText[] | undefined): OnboardingCheck {
  const profile = profileBody(values);
  if (!profile.ok) return { ok: false, error: 'Indique ton prénom.' };
  if (!consent) return { ok: false, error: 'Accepte les conditions et la politique de confidentialité pour continuer.' };
  const required = (texts ?? []).filter((t) => (REQUIRED_DOCUMENTS as readonly string[]).includes(t.document));
  if (required.length < REQUIRED_DOCUMENTS.length) return { ok: false, error: 'Les textes ne sont pas encore chargés. Réessaie dans un instant.' };
  return { ok: true, body: profile.body, texts: required };
}

/** Pages accessibles pendant la première prise de contact (lecture des textes à accepter, déconnexion depuis le profil non incluse). */
export function isOnboardingPath(pathname: string): boolean {
  return pathname === '/app/bienvenue' || pathname.startsWith('/app/legal/');
}
