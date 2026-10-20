import Link from 'next/link';
import type { Metadata } from 'next';
import { CountryFields } from '@/components/Stage8ConfigViews';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, PageHeader } from '@/components/ui';
import { createCountry } from '../actions';

export const metadata: Metadata = { title: 'Ajouter un pays' };

/** A2 — créer un pays. Il naît fermé ; l’ouverture est une décision séparée et motivée. */
export default function NewCountry() {
  return (
    <>
      <PageHeader title="Ajouter un pays" subtitle="Le pays est créé fermé" />
      <Card>
        <form action={createCountry} className="stack">
          <CountryFields />
          <div className="row">
            <SubmitButton variant="primary">Enregistrer</SubmitButton>
            <Link className="btn" href="/pays" prefetch={false}>Annuler</Link>
          </div>
        </form>
      </Card>
    </>
  );
}
