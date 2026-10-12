import type { Metadata } from 'next';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { AdminRole, canAccess } from '@/lib/roles';

export const metadata: Metadata = { title: 'Exports' };

const EXPORTS = [
  { kind: 'trips', title: 'Trajets', text: 'Identifiants, itinéraires (libellés), horaires, places et participation. Aucune coordonnée.', roles: ['SUPPORT', 'FINANCE'] as AdminRole[] },
  { kind: 'bookings', title: 'Réservations', text: 'Identifiants, places, statuts et annulations. Aucun nom, aucune coordonnée.', roles: ['SUPPORT', 'FINANCE'] as AdminRole[] },
  { kind: 'users', title: 'Utilisateurs', text: 'Contient les numéros de téléphone (données personnelles) : réservé au support.', roles: ['SUPPORT'] as AdminRole[] },
];

export default async function Exports() {
  const me = await api<{ role: AdminRole }>('/admin/me');
  const role = me.data?.role;

  return (
    <>
      <PageHeader title="Exports" subtitle="Fichiers CSV (ouvrables dans Excel)" />
      <p className="muted">Chaque export est enregistré dans le journal d’audit. Ne partagez ces fichiers qu’avec les personnes habilitées.</p>
      {EXPORTS.filter((e) => role && canAccess(role, { roles: e.roles })).map((e) => (
        <Card key={e.kind} title={e.title}>
          <p>{e.text}</p>
          <a className="btn primary" href={`/api/export/${e.kind}`}>Télécharger (.csv)</a>
        </Card>
      ))}
    </>
  );
}
