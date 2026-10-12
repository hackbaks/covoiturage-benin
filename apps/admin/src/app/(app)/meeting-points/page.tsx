import type { Metadata } from 'next';
import { Card, Field, PageHeader, Table, one } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { api } from '@/lib/api';
import { createMeetingPoint } from './actions';

export const metadata: Metadata = { title: 'Points de rendez-vous' };

interface Point {
  id: string;
  name: string;
  zone: string;
  lat: number;
  lng: number;
  distanceM: number;
}

export default async function MeetingPoints({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const lat = one(sp.lat);
  const lng = one(sp.lng);
  const searched = lat !== undefined && lng !== undefined;
  const result = searched ? await api<Point[]>('/meeting-points', { query: { lat, lng, radiusM: 5000 } }) : null;

  return (
    <>
      <PageHeader title="Points de rendez-vous" subtitle="Lieux publics ou approuvés proposés aux conducteurs et aux passagers" />
      <p className="muted">
        Ils évitent d’exposer l’adresse exacte d’un domicile. Choisissez des lieux faciles à identifier et sûrs (carrefours, marchés, stations).
      </p>

      <Card title="Ajouter un point">
        <form action={createMeetingPoint} className="row">
          <Field label="Nom"><input name="name" required maxLength={120} placeholder="Carrefour Ganhi" /></Field>
          <Field label="Zone"><input name="zone" required maxLength={80} placeholder="Cotonou" /></Field>
          <Field label="Latitude"><input name="lat" required inputMode="decimal" pattern="-?[0-9]+(\.[0-9]+)?" placeholder="6.3703" /></Field>
          <Field label="Longitude"><input name="lng" required inputMode="decimal" pattern="-?[0-9]+(\.[0-9]+)?" placeholder="2.3912" /></Field>
          <SubmitButton variant="primary">Ajouter</SubmitButton>
        </form>
      </Card>

      <Card title="Rechercher autour d’une position">
        <form method="get" className="row">
          <Field label="Latitude"><input name="lat" defaultValue={lat} required inputMode="decimal" /></Field>
          <Field label="Longitude"><input name="lng" defaultValue={lng} required inputMode="decimal" /></Field>
          <SubmitButton pendingText="Recherche…">Rechercher (5 km)</SubmitButton>
        </form>
        {result && !result.ok && <p className="flash err" role="alert">{result.error}</p>}
        {result?.ok && (
          <Table head={['Nom', 'Zone', 'Position', 'Distance']} empty={(result.data?.length ?? 0) === 0}>
            {(result.data ?? []).map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.zone}</td>
                <td>{p.lat.toFixed(4)}, {p.lng.toFixed(4)}</td>
                <td>{Math.round(p.distanceM)} m</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
