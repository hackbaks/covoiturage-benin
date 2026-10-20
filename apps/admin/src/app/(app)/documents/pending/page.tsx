import Link from 'next/link';
import type { Metadata } from 'next';
import { Counter, LoadError, PendingDocumentsTable } from '@/components/Stage8VerifViews';
import { Field, PageHeader, Pager, intParam, one, oneOf } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { api } from '@/lib/api';
import { DOCUMENT_TYPES, DOCUMENT_REVIEW_ROLES, EXPIRY_FILTERS, PENDING_AGE_FILTERS, asPage, documentLabel, filterPending, type PendingDocument } from '@/lib/stage8-verif-model';
import { EP8 } from '@/lib/stage8-verif-endpoints';
import { currentRole, loadCountries } from '@/lib/stage8-verif-server';
import { canAccess } from '@/lib/roles';

export const metadata: Metadata = { title: 'Pièces à examiner' };

const isId = (v: string | undefined) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);

/** A11 : file des pièces à examiner (les plus anciennes d'abord). */
export default async function PendingDocuments({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const countryId = isId(one(sp.countryId));
  const type = oneOf(sp.type, DOCUMENT_TYPES);
  const age = oneOf(sp.age, ['late'] as const);
  const expiry = oneOf(sp.expiry, ['soon'] as const);
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 25;

  const [result, countries, role] = await Promise.all([
    api<unknown>(EP8.documentsPending, { query: { countryId, type, take, skip } }),
    loadCountries(),
    currentRole(),
  ]);
  const page = result.ok ? asPage<PendingDocument>(result.data) : null;
  const items = page ? filterPending(page.items, { age, expiry }) : [];
  const canReview = !!role && canAccess(role, { roles: DOCUMENT_REVIEW_ROLES });
  const names = new Map(countries.map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader title="Pièces à examiner" subtitle="Les plus anciennes en premier" />
      <form className="row card" method="get">
        <Field label="Pays">
          <select name="countryId" defaultValue={countryId ?? ''}>
            <option value="">Tous les pays</option>
            {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Type de pièce">
          <select name="type" defaultValue={type ?? ''}>
            <option value="">Tous les types</option>
            {DOCUMENT_TYPES.map((t) => <option key={t} value={t}>{documentLabel(t)}</option>)}
          </select>
        </Field>
        <Field label="Ancienneté">
          <select name="age" defaultValue={age ?? ''}>
            {PENDING_AGE_FILTERS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
        </Field>
        <Field label="Expiration">
          <select name="expiry" defaultValue={expiry ?? ''}>
            {EXPIRY_FILTERS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
        </Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Filtrer</SubmitButton>
        <Link className="btn" prefetch={false} href="/documents/pending">Réinitialiser</Link>
      </form>

      {!result.ok || !page ? (
        <LoadError message={result.error ?? 'La file des pièces est indisponible.'}>
          {' '}<Link href="/documents/pending" prefetch={false}>Réessayer</Link>
        </LoadError>
      ) : (
        <>
          <div className="grid"><Counter title="Pièces en attente" value={page.total} alert={page.total > 0} /></div>
          {(age || expiry) && <p className="muted small">Les filtres « ancienneté » et « expiration » portent sur la page affichée ({page.items.length} pièces chargées).</p>}
          <PendingDocumentsTable items={items} countries={names} canReview={canReview} />
          <Pager path="/documents/pending" query={{ countryId, type, age, expiry }} take={take} skip={skip} count={page.items.length} />
        </>
      )}
    </>
  );
}
