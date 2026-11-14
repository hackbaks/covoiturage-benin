import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PlaceHint, PlaceSuggestion } from '@/lib/api-types';
import { currentPosition, loadSuggestions, MAX_SUGGESTIONS } from '@/lib/places';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
import { PlaceField } from '@/components/ui/PlaceField';

const place = (label: string, withLocation = true): PlaceSuggestion => ({ label, placeId: label, location: withLocation ? { lat: 6.37, lng: 2.39 } : undefined });
const hint = (label: string): PlaceHint => ({ label, lat: 6.4, lng: 2.4 }) as PlaceHint;

describe('Suggestions de lieux', () => {
  it('n’interroge pas le serveur sous deux caractères', async () => {
    const a = vi.fn();
    expect(await loadSuggestions(' c ', a, a)).toEqual([]);
    expect(a).not.toHaveBeenCalled();
  });

  it('met les lieux fréquents avant la cartographie et retire les doublons', async () => {
    const r = await loadSuggestions('Cot', async () => [place('Cotonou'), place('Cotonou Akpakpa')], async () => [hint('cotonou'), hint('Carrefour Cotonou')]);
    expect(r.map((s) => s.label)).toEqual(['cotonou', 'Carrefour Cotonou', 'Cotonou Akpakpa']);
  });

  it('la panne d’une source n’empêche pas l’autre', async () => {
    const down = () => Promise.reject(new Error('503'));
    expect((await loadSuggestions('Cot', down, async () => [hint('Carrefour')])).map((s) => s.label)).toEqual(['Carrefour']);
    expect((await loadSuggestions('Cot', async () => [place('Cotonou')], down)).map((s) => s.label)).toEqual(['Cotonou']);
    expect(await loadSuggestions('Cot', down, down)).toEqual([]);
  });

  it(`n’en garde que ${MAX_SUGGESTIONS}`, async () => {
    const many = Array.from({ length: 12 }, (_, i) => place(`Lieu ${i}`));
    expect(await loadSuggestions('Lieu', async () => many, async () => [])).toHaveLength(MAX_SUGGESTIONS);
  });
});

describe('Position de l’appareil', () => {
  const geo = (impl: (ok: PositionCallback, ko: PositionErrorCallback) => void) => ({ getCurrentPosition: impl }) as Pick<Geolocation, 'getCurrentPosition'>;

  it('renvoie la position', async () => {
    const r = await currentPosition(geo((ok) => ok({ coords: { latitude: 6.37, longitude: 2.39 } } as GeolocationPosition)));
    expect(r).toEqual({ ok: true, position: { lat: 6.37, lng: 2.39 } });
  });

  it('explique un refus d’autorisation et une position indisponible (messages du mobile)', async () => {
    const denied = await currentPosition(geo((_ok, ko) => ko({ code: 1 } as GeolocationPositionError)));
    expect(denied).toEqual({ ok: false, error: 'Autorise la localisation dans les réglages pour utiliser ta position.' });
    const unavailable = await currentPosition(geo((_ok, ko) => ko({ code: 2 } as GeolocationPositionError)));
    expect(unavailable).toEqual({ ok: false, error: 'Position indisponible. Saisis un lieu à la place.' });
    expect(await currentPosition(undefined)).toEqual({ ok: false, error: 'Position indisponible. Saisis un lieu à la place.' });
  });
});

describe('Champ lieu', () => {
  it('propose la position de l’appareil tant qu’aucun lieu n’est choisi, avec un libellé visible', () => {
    const html = renderToStaticMarkup(<PlaceField label="Départ" value={null} onChange={() => undefined} />);
    expect(html).toContain('>Départ</label>');
    expect(html).toContain('placeholder="Ville, quartier, carrefour…"');
    expect(html).toContain('Utiliser ma position');
  });

  it('confirme le lieu choisi et masque la position', () => {
    const html = renderToStaticMarkup(<PlaceField label="Départ" value={{ label: 'Cotonou', location: { lat: 6.37, lng: 2.39 } }} onChange={() => undefined} />);
    expect(html).toContain('✓ Lieu choisi');
    expect(html).toContain('value="Cotonou"');
    expect(html).not.toContain('Utiliser ma position');
  });

  it('peut masquer la position (destination)', () => {
    expect(renderToStaticMarkup(<PlaceField label="Destination" value={null} onChange={() => undefined} allowCurrentLocation={false} />)).not.toContain('Utiliser ma position');
  });
});

describe('En-tête Permissions-Policy', () => {
  it('autorise la géolocalisation pour le site lui-même (SOS, ma position) et rien d’autre', () => {
    const cfg = readFileSync(path.resolve(__dirname, '../../next.config.mjs'), 'utf8');
    const policy = /key: 'Permissions-Policy', value: '([^']+)'/.exec(cfg)![1];
    expect(policy).toContain('geolocation=(self)');
    for (const denied of ['camera=()', 'microphone=()', 'payment=()', 'usb=()']) expect(policy).toContain(denied);
  });
});
