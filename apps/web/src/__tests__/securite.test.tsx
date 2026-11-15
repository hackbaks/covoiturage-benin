import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { REPORT_REASONS, reportBody } from '@/lib/report';
import { bestPosition } from '@/lib/sos';
import { FALLBACK_EMERGENCY_NUMBERS } from '@/lib/emergency';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import BlockedPage from '@/app/app/(connecte)/bloques/page';
import ReportPage from '@/app/app/(connecte)/signaler/page';
import SosPage from '@/app/app/(connecte)/urgence/page';
import { Blocked } from '@/components/safety/Blocked';
import { Report } from '@/components/safety/Report';
import { Sos } from '@/components/safety/Sos';

const wrap = (el: React.ReactNode, seed: (qc: QueryClient) => void = () => undefined) => {
  const qc = new QueryClient();
  seed(qc);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
};

describe('Signaler une personne', () => {
  it('propose les motifs du mobile, les détails et le blocage quand la personne est connue', () => {
    const html = wrap(<Report bookingId="b1" tripId="t1" targetId="u2" />);
    for (const s of ['Que s’est-il passé ?', 'Sécurité', 'Conduite dangereuse', 'Harcèlement', 'Participation excessive', 'Absence', 'Fraude', 'Autre', 'Détails (facultatif)', 'Envoyer le signalement', 'Bloquer cette personne']) expect(html).toContain(s);
    expect(REPORT_REASONS).toHaveLength(7);
  });

  it('sans personne ciblée : pas de blocage', () => {
    expect(wrap(<Report bookingId="b1" />)).not.toContain('Bloquer cette personne');
  });

  it('le corps n’envoie la personne que sans réservation ni trajet, et ignore des détails vides', () => {
    expect(reportBody('SAFETY', '  ', { bookingId: 'b', tripId: 't', targetId: 'u' })).toEqual({ reason: 'SAFETY', bookingId: 'b', tripId: 't', targetId: undefined, details: undefined });
    expect(reportBody('FRAUD', ' preuve ', { targetId: 'u' })).toEqual({ reason: 'FRAUD', bookingId: undefined, tripId: undefined, targetId: 'u', details: 'preuve' });
  });

  it('la page lit les paramètres de l’adresse', async () => {
    expect(await ReportPage({ searchParams: Promise.resolve({ bookingId: 'b', targetId: 'u' }) })).toBeTruthy();
  });
});

describe('Personnes bloquées', () => {
  it('liste les personnes avec « Débloquer »', () => {
    const html = wrap(<Blocked />, (qc) => qc.setQueryData(['blocks'], [{ blockedId: 'u2', createdAt: 'x', blocked: { firstName: 'Koffi' } }]));
    expect(html).toContain('Koffi');
    expect(html).toContain('Débloquer');
  });

  it('liste vide', () => {
    expect(wrap(<Blocked />, (qc) => qc.setQueryData(['blocks'], []))).toContain('Personne n’est bloqué');
  });

  it('la page se rend', () => expect(BlockedPage()).toBeTruthy());
});

describe('Urgence', () => {
  it('affiche d’abord les numéros de secours, puis l’alerte à l’équipe', () => {
    const html = wrap(<Sos tripId="t1" />);
    expect(html).toContain('Besoin d’aide ?');
    expect(html).toContain('En danger immédiat, appelle d’abord les secours');
    for (const n of FALLBACK_EMERGENCY_NUMBERS) expect(html).toContain(`href="tel:${n.number}"`);
    expect(html.indexOf('Appeler les secours')).toBeLessThan(html.indexOf('Prévenir notre équipe'));
    expect(html).toContain('Envoyer une alerte');
    expect(html).toContain('Ce n’est pas un appel de secours.');
  });

  it('la position ne bloque jamais : refus, absence ou délai donnent null', async () => {
    expect(await bestPosition(undefined)).toBeNull();
    expect(await bestPosition({ getCurrentPosition: (_ok, err) => err?.({ code: 1 } as GeolocationPositionError) })).toBeNull();
    expect(await bestPosition({ getCurrentPosition: () => undefined }, 20)).toBeNull();
    expect(await bestPosition({ getCurrentPosition: () => { throw new Error('x'); } })).toBeNull();
    expect(await bestPosition({ getCurrentPosition: (ok) => ok({ coords: { latitude: 6.37, longitude: 2.39 } } as GeolocationPosition) })).toEqual({ lat: 6.37, lng: 2.39 });
  });

  it('la page lit le trajet de l’adresse', async () => expect(await SosPage({ searchParams: Promise.resolve({ tripId: 't1' }) })).toBeTruthy());
});

describe('Liens de sécurité', () => {
  it('chaque page mène quelque part qui existe', () => {
    for (const href of ['/app/signaler', '/app/bloques', '/app/urgence']) expect(pageExists(href), href).toBe(true);
  });
});
