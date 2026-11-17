import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CookieBanner, ManageCookiesButton } from '@/components/CookieBanner';
import { Footer } from '@/components/Footer';
import { allowsOptional, CONSENT_COOKIE, CONSENT_MAX_AGE_SECONDS, CONSENT_VERSION, consentCookie, readConsent } from '@/lib/consent';
import { SITE_PAGES } from '@/data/legal-site';
import { LEGAL_NAV } from '@/lib/site';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/session';

const NOW = new Date('2030-01-15T10:00:00Z');

describe('choix sur les cookies', () => {
  it('mémorise un refus et un accord avec leur date, 6 mois, sans cookie illisible côté serveur', () => {
    const c = consentCookie('refused', NOW, true);
    expect(c).toContain(`${CONSENT_COOKIE}=`);
    expect(c).toContain(`Max-Age=${CONSENT_MAX_AGE_SECONDS}`);
    expect(c).toContain('SameSite=Lax');
    expect(c).toContain('Secure');
    expect(consentCookie('accepted', NOW, false)).not.toContain('Secure');
    expect(readConsent(`a=1; ${c.split(';')[0]}; b=2`)).toEqual({ v: CONSENT_VERSION, choice: 'refused', at: NOW.toISOString() });
  });

  it('sans choix, après un refus, ou avec un cookie corrompu ou d’une ancienne version : aucun cookie facultatif autorisé', () => {
    expect(allowsOptional('')).toBe(false);
    expect(allowsOptional(consentCookie('refused', NOW, false).split(';')[0])).toBe(false);
    expect(allowsOptional(`${CONSENT_COOKIE}=%7Bn'importe`)).toBe(false);
    expect(allowsOptional(`${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify({ v: 0, choice: 'accepted', at: NOW.toISOString() }))}`)).toBe(false);
    expect(allowsOptional(`${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify({ v: CONSENT_VERSION, choice: 'accepted', at: 'pas une date' }))}`)).toBe(false);
  });

  it('seul un accord explicite autorise les cookies facultatifs', () => {
    expect(allowsOptional(consentCookie('accepted', NOW, false).split(';')[0])).toBe(true);
  });
});

describe('bandeau de cookies', () => {
  it('n’affiche rien au premier rendu (le choix est lu dans le navigateur)', () => {
    expect(renderToStaticMarkup(<CookieBanner />)).toBe('');
  });
  it('le pied de page permet de rouvrir le choix', () => {
    expect(renderToStaticMarkup(<ManageCookiesButton />)).toContain('Gérer mes cookies');
    expect(renderToStaticMarkup(<Footer />)).toContain('Gérer mes cookies');
  });
});

describe('pages mentions légales et cookies', () => {
  it('sont reliées depuis le pied de page', () => {
    const html = renderToStaticMarkup(<Footer />);
    for (const href of ['/mentions-legales', '/cookies']) {
      expect(LEGAL_NAV.some((i) => i.href === href)).toBe(true);
      expect(html).toContain(`href="${href}"`);
    }
  });

  it('la politique de cookies liste chaque cookie réellement déposé et dit qu’il n’y a aucun traceur', () => {
    const text = SITE_PAGES.cookies.paragraphs.join('\n');
    for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, CONSENT_COOKIE]) expect(text).toContain(name);
    expect(text).toContain('aucun cookie publicitaire');
    expect(text).toContain('Tout refuser');
    expect(text).toContain('Gérer mes cookies');
  });

  it('les mentions légales gardent leurs champs à compléter entre crochets (rien d’inventé)', () => {
    const text = SITE_PAGES['mentions-legales'].paragraphs.join('\n');
    expect(text).toContain('[raison sociale]');
    expect(text).toContain('[numéro RCCM]');
    expect(text).toContain('Inter');
    expect(text).toContain('Lucide');
  });
});
