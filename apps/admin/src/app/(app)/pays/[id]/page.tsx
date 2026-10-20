import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CountryFields, LoadError, OpenClosedBadge } from '@/components/Stage8ConfigViews';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, KeyValue, PageHeader } from '@/components/ui';
import { isUuid } from '@/lib/file-proxy';
import { REASON_RULES } from '@/lib/reason';
import type { CountryRow } from '@/lib/stage8-config-api';
import { loadCountries } from '@/lib/stage8-config-server';
import { setCountryStatus, updateCountry } from '../actions';

export const metadata: Metadata = { title: 'Pays : modifier' };

/** A2 — modifier un pays ; zone de danger « Fermer ce pays ». */
export default async function EditCountry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const r = await loadCountries();
  if (!r.ok || !r.data) return <LoadError message={r.error ?? 'Pays indisponible.'} />;
  const c: CountryRow | undefined = r.data.find((x) => x.id === id);
  if (!c) notFound();

  return (
    <>
      <PageHeader title={c.name} subtitle={`${c.isoCode} · ${c.currencyCode}`}>
        <Link className="btn" href="/pays" prefetch={false}>← Retour aux pays</Link>
      </PageHeader>
      <Card title="Informations">
        <form action={updateCountry} className="stack">
          <input type="hidden" name="id" value={c.id} />
          <CountryFields country={c} />
          <div className="row">
            <SubmitButton variant="primary">Enregistrer</SubmitButton>
            <Link className="btn" href="/pays" prefetch={false}>Annuler</Link>
          </div>
        </form>
      </Card>
      <Card title="Situation">
        <KeyValue
          items={[
            ['Statut', <OpenClosedBadge key="s" status={c.status} />],
            ['Villes', <Link key="v" href={`/pays/villes?pays=${c.id}`} prefetch={false}>{c._count?.cities ?? 0} · gérer</Link>],
            ['Corridors', <Link key="c" href={`/corridors?pays=${c.id}`} prefetch={false}>{c._count?.corridors ?? 0} · gérer</Link>],
            ['Réglages', <Link key="r" href={`/reglages-pays?pays=${c.id}`} prefetch={false}>réglages du pays</Link>],
            ['Pièces exigées', <Link key="p" href={`/pieces-exigees?pays=${c.id}`} prefetch={false}>pièces exigées</Link>],
          ]}
        />
      </Card>
      <Card title={c.status === 'ACTIVE' ? 'Zone de danger' : 'Ouverture du pays'}>
        {c.status === 'ACTIVE' ? (
          <ConfirmDialog
            trigger="Fermer ce pays"
            title={`Fermer le pays ${c.name}`}
            variant="danger"
            confirmLabel="Fermer ce pays"
            action={setCountryStatus}
            fields={{ id: c.id, status: 'INACTIVE' }}
            reasonRule={REASON_RULES.review}
            consequence={<p>Un pays fermé n’accepte plus de nouvelle publication ni de nouvelle réservation. L’API refuse la fermeture du dernier pays ouvert.</p>}
          />
        ) : (
          <ConfirmDialog
            trigger="Ouvrir ce pays"
            title={`Ouvrir le pays ${c.name}`}
            confirmLabel="Ouvrir ce pays"
            action={setCountryStatus}
            fields={{ id: c.id, status: 'ACTIVE' }}
            reasonRule={REASON_RULES.review}
            consequence={<p>Le pays devient disponible à la publication et à la réservation. Vérifiez d’abord ses villes, ses corridors et ses règles financières.</p>}
          />
        )}
      </Card>
    </>
  );
}
