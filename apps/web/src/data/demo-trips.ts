/**
 * DONNÉES DE DÉMONSTRATION. La recherche de l'API (GET /search) exige une connexion : le site public
 * affiche donc ces trajets fictifs, toujours étiquetés « Données de démonstration ». Aucun conducteur n'est réel.
 */
export const DEMO_LABEL = 'Données de démonstration';

/** Taux de commission utilisé uniquement pour l'exemple d'affichage ; le taux réel est fixé par la plateforme. */
export const DEMO_COMMISSION_RATE = 0.1;

export interface DemoTrip {
  id: string;
  from: string;
  to: string;
  /** Heure de départ (HH:MM) d'un trajet régulier de démonstration. */
  departureTime: string;
  durationMinutes: number;
  /** Prix par place fixé par le conducteur, en FCFA. */
  price: number;
  /** Devise du trajet (code ISO 4217) : le prix est toujours affiché dans cette devise. */
  currencyCode: string;
  /** Mode de réservation du trajet (BookingMode de l'API). */
  bookingMode: 'AUTOMATIC' | 'MANUAL';
  seats: number;
  driverLabel: string;
  rating: number;
  ratingCount: number;
  vehicle: string;
  meetingPoint: string;
  note: string;
}

export const DEMO_TRIPS: readonly DemoTrip[] = [
  { id: 'demo-1', from: 'Porto-Novo', to: 'Cotonou', departureTime: '06:30', durationMinutes: 50, price: 1500, currencyCode: 'XOF', bookingMode: 'AUTOMATIC', seats: 3, driverLabel: 'Conducteur A', rating: 4.8, ratingCount: 31, vehicle: 'Berline blanche, climatisée', meetingPoint: 'Place Jean Bayol, Porto-Novo', note: 'Départ ponctuel. Un petit bagage par personne.' },
  { id: 'demo-2', from: 'Porto-Novo', to: 'Cotonou', departureTime: '07:15', durationMinutes: 55, price: 1200, currencyCode: 'XOF', bookingMode: 'MANUAL', seats: 2, driverLabel: 'Conductrice B', rating: 4.6, ratingCount: 12, vehicle: 'Monospace gris', meetingPoint: 'Gare routière de Porto-Novo', note: 'Arrêt possible à Sèmè-Kpodji sur demande.' },
  { id: 'demo-3', from: 'Cotonou', to: 'Porto-Novo', departureTime: '17:30', durationMinutes: 60, price: 1500, currencyCode: 'XOF', bookingMode: 'AUTOMATIC', seats: 4, driverLabel: 'Conducteur C', rating: 4.9, ratingCount: 58, vehicle: 'SUV noir', meetingPoint: 'Carrefour Étoile Rouge, Cotonou', note: 'Retour de fin de journée.' },
  { id: 'demo-4', from: 'Cotonou', to: 'Porto-Novo', departureTime: '18:10', durationMinutes: 65, price: 1000, currencyCode: 'XOF', bookingMode: 'MANUAL', seats: 1, driverLabel: 'Conductrice D', rating: 4.5, ratingCount: 9, vehicle: 'Citadine rouge', meetingPoint: 'Marché de Dantokpa, Cotonou', note: 'Une seule place restante.' },
  { id: 'demo-5', from: 'Porto-Novo', to: 'Cotonou', departureTime: '12:00', durationMinutes: 50, price: 2000, currencyCode: 'XOF', bookingMode: 'MANUAL', seats: 3, driverLabel: 'Conducteur E', rating: 4.7, ratingCount: 22, vehicle: 'Berline argentée', meetingPoint: 'Hôtel de ville de Porto-Novo', note: 'Départ en milieu de journée.' },
  { id: 'demo-6', from: 'Cotonou', to: 'Porto-Novo', departureTime: '08:00', durationMinutes: 60, price: 1300, currencyCode: 'XOF', bookingMode: 'AUTOMATIC', seats: 2, driverLabel: 'Conducteur F', rating: 4.4, ratingCount: 7, vehicle: 'Pick-up double cabine', meetingPoint: "Stade de l'Amitié, Cotonou", note: 'Trajet du matin.' },
];

export function findDemoTrip(id: string): DemoTrip | undefined {
  return DEMO_TRIPS.find((t) => t.id === id);
}

/** Commission d'exemple, arrondie au franc. */
export function demoCommission(price: number): number {
  return Math.round(price * DEMO_COMMISSION_RATE);
}

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export interface TripFilters {
  from?: string;
  to?: string;
  places?: number;
  maxPrice?: number;
  sort?: 'time' | 'price';
}

/** Filtre et trie les trajets de démonstration (sans mutation de la liste d'origine). */
export function filterDemoTrips(filters: TripFilters, trips: readonly DemoTrip[] = DEMO_TRIPS): DemoTrip[] {
  const from = strip(filters.from ?? '');
  const to = strip(filters.to ?? '');
  const matched = trips.filter(
    (t) =>
      (!from || strip(t.from).includes(from)) &&
      (!to || strip(t.to).includes(to)) &&
      (!filters.places || t.seats >= filters.places) &&
      (!filters.maxPrice || t.price <= filters.maxPrice),
  );
  const byTime = (a: DemoTrip, b: DemoTrip) => a.departureTime.localeCompare(b.departureTime);
  const byPrice = (a: DemoTrip, b: DemoTrip) => a.price - b.price || byTime(a, b);
  return [...matched].sort(filters.sort === 'price' ? byPrice : byTime);
}

export function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(amount).replace(/\s/g, ' ')} FCFA`;
}
