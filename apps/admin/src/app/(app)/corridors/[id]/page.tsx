import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LoadError, OpenClosedBadge } from '@/components/Stage8ConfigViews';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, KeyValue, PageHeader, one } from '@/components/ui';
import { api } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';
import { formatXof } from '@/lib/format';
import { REASON_RULES } from '@/lib/reason';
import { CFG, type CorridorRow } from '@/lib/stage8-config-api';
import { setCorridorStatus, setFareCap } from '../actions';

export const metadata: Metadata = { title: 'Corridor' };

/**
 * A5 — modifier un corridor. L'API ne permet pas de changer les villes d'un corridor existant : seuls le plafond de prix
 * et l'ouverture se modifient. Le corridor est retrouvé dans la liste de son pays (`?pays=`), aucune route ne lit un corridor seul.
 */
export default async function EditCorridor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const countryId = one((await searchParams).pays);
  if (!isUuid(id) || !isUuid(countryId)) notFound();
  const r = await api<CorridorRow[]>(CFG.corridors(countryId));
  if (!r.ok || !r.data) return <LoadError message={r.error ?? 'Corridor indisponible.'} />;
  const c = r.data.find((x) => x.id === id);
  if (!c) notFound();
  const title = `${c.originCity.name} → ${c.destinationCity.name}`;

  return (
    <>
      <PageHeader title={title} subtitle="Corridor orienté : l’aller et le retour sont deux corridors">
        <Link className="btn" href="/corridors" prefetch={false}>← Retour aux corridors</Link>
      </PageHeader>
      <Card title="Situation">
        <KeyValue items={[['Statut', <OpenClosedBadge key="s" status={c.status} />], ['Plafond de prix', c.maxFareXof === null ? 'Aucun plafond' : formatXof(c.maxFareXof)]]} />
        <p className="muted small">Les villes d’un corridor existant ne se modifient pas : créez un autre corridor si l’axe change.</p>
      </Card>
      <Card title="Plafond de prix">
        <form action={setFareCap} className="stack">
          <input type="hidden" name="id" value={c.id} />
          <input type="hidden" name="countryId" value={countryId} />
          <label>
            Plafond de prix (FCFA)
            <input name="maxFareXof" type="number" inputMode="numeric" min={0} max={1_000_000} step={1} defaultValue={c.maxFareXof ?? ''} />
            <span className="muted small">Laisser vide = pas de plafond sur cet axe. Appliqué seulement si le plafond du pays est activé.</span>
          </label>
          <label>
            Motif (obligatoire)
            <input name="reason" required minLength={REASON_RULES.review.min} maxLength={REASON_RULES.review.max} />
          </label>
          <div className="row"><SubmitButton variant="primary">Enregistrer</SubmitButton></div>
        </form>
      </Card>
      <Card title={c.status === 'ACTIVE' ? 'Fermeture' : 'Ouverture'}>
        <ConfirmDialog
          trigger={c.status === 'ACTIVE' ? 'Fermer ce corridor' : 'Ouvrir ce corridor'}
          title={`${c.status === 'ACTIVE' ? 'Fermer' : 'Ouvrir'} le corridor ${title}`}
          variant={c.status === 'ACTIVE' ? 'danger' : 'primary'}
          confirmLabel={c.status === 'ACTIVE' ? 'Fermer' : 'Ouvrir'}
          action={setCorridorStatus}
          fields={{ id: c.id, countryId, status: c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }}
          reasonRule={REASON_RULES.review}
          consequence={c.status === 'ACTIVE' ? <p>Le corridor n’est plus proposé pour de nouveaux trajets.</p> : <p>Le corridor devient disponible. L’API refuse l’ouverture si l’une des deux villes est fermée.</p>}
        />
      </Card>
    </>
  );
}
