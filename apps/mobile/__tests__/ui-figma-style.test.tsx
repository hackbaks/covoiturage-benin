import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Text as NativeText } from 'react-native';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));
jest.mock('../src/api', () => ({ ratingSummary: jest.fn().mockResolvedValue({ average: 4.5, count: 4 }) }));

import { headerShadow, lightTheme } from '../src/design/tokens.generated';
import { Avatar, initialsOf, tintFor } from '../src/ui/Avatar';
import { Eyebrow } from '../src/ui/Eyebrow';
import { IconCircle, RouteStops, SeatSegments, SectionTitle, StatusPill } from '../src/ui/components';
import { Badge, Button, Card, Num, PageTitle } from '../src/ui/kit';
import { eyebrowStyle, headerShadowStyle, tabBarShadowStyle } from '../src/ui/theme';
import { SeatsBlock } from '../src/trips/DriverTripBlocks';

const flat = (style: unknown): Record<string, any> => Object.assign({}, ...[style].flat(5).filter(Boolean));

describe('Eyebrow', () => {
  it('petites majuscules espacées, discrètes, texte réel conservé', async () => {
    await render(<Eyebrow>Trajet</Eyebrow>);
    const el = screen.getByText('Trajet');
    const s = flat(el.props.style);
    expect(s.textTransform).toBe('uppercase');
    expect(s.fontSize).toBe(eyebrowStyle.fontSize);
    expect(s.fontSize).toBeLessThanOrEqual(11);
    expect(s.letterSpacing).toBeGreaterThanOrEqual(0.06 * s.fontSize);
    expect(s.letterSpacing).toBeLessThanOrEqual(0.12 * s.fontSize);
    expect(s.color).toBe(lightTheme.muted);
  });

  it('PageTitle : eyebrow au-dessus d’un titre exposé comme en-tête', async () => {
    await render(<PageTitle eyebrow="Réservation">Mes réservations</PageTitle>);
    expect(screen.getByText('Réservation')).toBeTruthy();
    expect(screen.getByRole('header').props.children).toBe('Mes réservations');
  });
});

describe('Avatar', () => {
  it('initiales : prénom + nom, un seul mot, vide', () => {
    expect(initialsOf('Alain Dossou')).toBe('AD');
    expect(initialsOf('Marina Kpadonou Agbo')).toBe('MA');
    expect(initialsOf('Rodrigue')).toBe('RO');
    expect(initialsOf('  ')).toBe('?');
    expect(initialsOf(null)).toBe('?');
    expect(initialsOf('élodie')).toBe('ÉL');
  });

  it('teinte stable, bleue ou orange, avec les paires du design system', async () => {
    expect(tintFor('Alain')).toBe(tintFor('Alain'));
    await render(<><Avatar name="Alain Dossou" tint="blue" label="Alain" /><Avatar name="Marina K" tint="orange" label="Marina" /></>);
    expect(flat(screen.getByLabelText('Alain').props.style)).toMatchObject({ backgroundColor: lightTheme.accentSoft, borderRadius: 24, width: 48 });
    expect(flat(screen.getByLabelText('Marina').props.style).backgroundColor).toBe(lightTheme.accentWarmSoft);
    expect(screen.getByText('AD')).toBeTruthy();
  });

  it('décoratif quand le nom est écrit à côté (non annoncé)', async () => {
    await render(<Avatar name="Alain" />);
    expect(screen.queryByRole('image')).toBeNull();
    expect(screen.getByText('AL', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('SectionTitle', () => {
  it('compteur dans une pastille ronde orange ; libellé accessible avec le nombre', async () => {
    await render(<SectionTitle title="Demandes en attente" count={2} aside="Expiration 20:00" />);
    expect(screen.getByLabelText('Demandes en attente (2)')).toBeTruthy();
    const pill = screen.getByText('2').parent!;
    const s = flat(pill.props.style);
    expect(s.backgroundColor).toBe(lightTheme.accentWarm);
    expect(s.borderRadius).toBe(s.height / 2);
    expect(flat(screen.getByText('2').props.style).color).toBe(lightTheme.onPrimary);
    expect(screen.getByText('Expiration 20:00')).toBeTruthy();
  });

  it('variante bleue ; sans compteur, aucune pastille', async () => {
    const { unmount } = await render(<SectionTitle title="Passagers" count={1} countTone="blue" />);
    expect(flat(screen.getByText('1').parent!.props.style).backgroundColor).toBe(lightTheme.accentSoft);
    await unmount();
    await render(<SectionTitle title="Mes documents" />);
    expect(screen.getByLabelText('Mes documents')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });
});

describe('SeatSegments', () => {
  it('une case par place, pleines = occupées ; annoncé comme une progression', async () => {
    await render(<SeatSegments total={3} booked={1} label="1 place(s) réservée(s) sur 3" />);
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityValue).toMatchObject({ min: 0, max: 3, now: 1 });
    expect(bar.props.accessibilityLabel).toBe('1 place(s) réservée(s) sur 3');
    // L'état est écrit sous chaque case : jamais porté par la couleur seule.
    expect(screen.getByText('Place 1 : occupée')).toBeTruthy();
    expect(screen.getByText('Place 2 : libre')).toBeTruthy();
    expect(screen.getByText('Place 3 : libre')).toBeTruthy();
  });

  it('borne les valeurs ; au-delà de 4 places, pas de légende ; zéro place : rien', async () => {
    const { unmount } = await render(<SeatSegments total={6} booked={9} label="x" />);
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(6);
    expect(screen.queryByText(/Place 1/)).toBeNull();
    await unmount();
    await render(<SeatSegments total={0} booked={0} label="x" />);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('SeatsBlock : segments depuis les places de l’API', async () => {
    await render(<SeatsBlock trip={{ seatsTotal: 3, seatsAvailable: 2 }} />);
    expect(screen.getByLabelText('1 place(s) réservée(s) sur 3')).toBeTruthy();
    expect(screen.getByText(/2 places restantes/)).toBeTruthy();
  });
});

describe('Cartes, pastilles, boutons, nombres', () => {
  it('carte : fond blanc surfaceRaised, fine bordure, rayon 0, aucune ombre', async () => {
    await render(<Card><NativeText>contenu</NativeText></Card>);
    const s = flat(screen.getByText('contenu').parent!.props.style);
    expect(s).toMatchObject({ backgroundColor: lightTheme.surfaceRaised, borderColor: lightTheme.border, borderWidth: 1, borderRadius: 0 });
    expect(s.shadowOpacity).toBeUndefined();
    expect(s.elevation).toBeUndefined();
  });

  it('pastille de statut : point + libellé, teinte du design system', async () => {
    await render(<><StatusPill text="Confirmé" tone="good" /><Badge text="Sans point" dot={false} /></>);
    const pill = screen.getByText('Confirmé').parent!;
    expect(flat(pill.props.style).backgroundColor).toBe(lightTheme.status.success.bg);
    expect(pill.children).toHaveLength(2);
    expect(screen.getByText('Sans point').parent!.children).toHaveLength(1);
  });

  it('bouton avec icône : libellé obligatoire, ≥ 48 de haut, « Refuser » en fond atténué', async () => {
    const onPress = jest.fn();
    await render(<><Button title="Accepter" icon="check" onPress={onPress} /><Button title="Refuser" variant="secondary" onPress={() => {}} /></>);
    await fireEvent.press(screen.getByLabelText('Accepter'));
    expect(onPress).toHaveBeenCalled();
    const accept = flat(screen.getByLabelText('Accepter').props.style);
    expect(accept.backgroundColor).toBe(lightTheme.primary);
    expect(accept.minHeight).toBeGreaterThanOrEqual(48);
    expect(flat(screen.getByLabelText('Refuser').props.style).backgroundColor).toBe(lightTheme.surfaceMuted);
  });

  it('nombres : chiffres tabulaires', async () => {
    await render(<Num strong>2 500 FCFA</Num>);
    expect(flat(screen.getByText('2 500 FCFA').props.style).fontVariant).toEqual(['tabular-nums']);
  });

  it('icône dans un rond teinté ; trajet en deux points reliés', async () => {
    await render(<><IconCircle name="truck" tint="orange" size={40} /><RouteStops origin="Cotonou" destination="Porto-Novo" originTime="07:00" /></>);
    expect(screen.getByLabelText('De Cotonou à Porto-Novo')).toBeTruthy();
    expect(screen.getByText('07:00')).toBeTruthy();
  });

  it('ombre d’en-tête : très légère, remontée pour la barre d’onglets, jamais sur les cartes', () => {
    expect(headerShadowStyle).toBe(headerShadow);
    expect(headerShadow.shadowOpacity).toBeLessThanOrEqual(0.1);
    expect(tabBarShadowStyle.shadowOffset.height).toBe(-headerShadow.shadowOffset.height);
  });
});

describe('BookingCard (demande en attente)', () => {
  it('avatar à initiales, places demandées, prise en charge, Refuser puis Accepter côte à côte', async () => {
    const { BookingCard } = require('../src/trips/DriverTripBlocks');
    const { QueryClient, QueryClientProvider } = require('@tanstack/react-query');
    const onAccept = jest.fn();
    const booking = { id: 'b1', status: 'PENDING', seats: 1, pickupLabel: 'Place de l’Étoile Rouge', dropoffLabel: null, expiresAt: null, createdAt: '', passenger: { id: 'p1', firstName: 'Alain' } };
    await render(
      <QueryClientProvider client={new QueryClient()}>
        <BookingCard booking={booking} tripStatus="SCHEDULED" tripId="t1" busy={false} onAccept={onAccept} onReject={() => {}} onNoShow={() => {}} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('AL', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('1 place')).toBeTruthy();
    expect(screen.getByText('Prise en charge : Place de l’Étoile Rouge')).toBeTruthy();
    const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(labels.indexOf('Refuser')).toBeLessThan(labels.indexOf('Accepter'));
    await fireEvent.press(screen.getByLabelText('Accepter'));
    expect(onAccept).toHaveBeenCalled();
  });
});
