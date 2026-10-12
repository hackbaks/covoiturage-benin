import Link from 'next/link';
import type { Metadata } from 'next';
import { Card, Empty, PageHeader } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { handleEmergency } from './actions';

export const metadata: Metadata = { title: 'Urgences' };

interface Row {
  id: string;
  userId: string;
  tripId: string | null;
  note: string | null;
  handled: boolean;
  createdAt: string;
  handledAt: string | null;
  /** Absentes quand le GPS de la personne était indisponible. */
  lat: number | null;
  lng: number | null;
  firstName: string | null;
  phone: string;
}

export default async function Emergencies({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const showAll = (await searchParams).all === '1';
  const rows = await apiOrThrow<Row[]>('/admin/emergencies', showAll ? {} : { handled: false });

  return (
    <>
      <PageHeader title="Urgences" subtitle={showAll ? 'Historique récent' : 'Alertes non traitées'}>
        <Link className="btn" prefetch={false} href={showAll ? '/emergencies' : '/emergencies?all=1'}>{showAll ? 'Voir les non traitées' : 'Voir tout l’historique'}</Link>
      </PageHeader>
      <p className="muted">
        L’équipe ne peut pas intervenir sur place : l’objectif est de joindre la personne, de vérifier sa situation et, si besoin,
        de prévenir les secours. Notez ce qui a été fait avant de clore l’alerte.
      </p>
      {rows.length === 0 && <Empty>Aucune alerte.</Empty>}
      {rows.map((e) => (
        <Card key={e.id} title={`${e.firstName ?? 'Utilisateur'} — ${formatDateTime(e.createdAt)}`}>
          <p>
            Téléphone : <a href={`tel:${e.phone}`}>{e.phone}</a>
            {' · '}
            {e.lat !== null && e.lng !== null ? (
              <a href={`https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lng}#map=16/${e.lat}/${e.lng}`} target="_blank" rel="noopener noreferrer">
                Position ({e.lat.toFixed(4)}, {e.lng.toFixed(4)})
              </a>
            ) : (
              <strong>Position indisponible : appelez la personne</strong>
            )}
            {e.tripId && <> · <Link href={`/trips/${e.tripId}`} prefetch={false}>Trajet</Link></>}
            {' · '}
            <Link href={`/users/${e.userId}`} prefetch={false}>Profil</Link>
          </p>
          {e.note && <blockquote style={{ margin: '.5rem 0', paddingLeft: '1rem', borderLeft: '3px solid var(--danger)' }}>{e.note}</blockquote>}
          {e.handled ? (
            <p className="muted">Traitée le {formatDateTime(e.handledAt)}.</p>
          ) : (
            <form action={handleEmergency} className="row">
              <input type="hidden" name="id" value={e.id} />
              <label style={{ flex: 1, minWidth: 240 }}>
                Ce qui a été fait
                <input name="note" maxLength={500} placeholder="Personne jointe, situation vérifiée…" />
              </label>
              <SubmitButton variant="primary" confirm="Clore cette alerte ?">Marquer comme traitée</SubmitButton>
            </form>
          )}
        </Card>
      ))}
    </>
  );
}
