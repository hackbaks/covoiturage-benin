import Link from 'next/link';
import type { Metadata } from 'next';
import { IncidentTable } from '@/components/IncidentViews';
import { SubmitButton } from '@/components/SubmitButton';
import { Field, PageHeader, Pager, intParam, oneOf } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { INCIDENT_CATEGORY_LABELS, STATUS_LABELS } from '@/lib/format';
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES, asItems, sortIncidents, type Incident } from '@/lib/incidents';

export const metadata: Metadata = { title: 'Incidents' };

export default async function Incidents({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = oneOf(sp.status, INCIDENT_STATUSES);
  const severity = oneOf(sp.severity, INCIDENT_SEVERITIES);
  const category = oneOf(sp.category, Object.keys(INCIDENT_CATEGORY_LABELS) as string[]);
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 25;
  const data = await apiOrThrow<unknown>(EP.incidents, { status, severity, category, take, skip });
  const items = sortIncidents(asItems<Incident>(data));

  return (
    <>
      <PageHeader title="Incidents et réclamations" subtitle="Les incidents critiques d’abord, puis les plus anciens">
        <Link className="btn" prefetch={false} href="/finance/disputes">Litiges financiers →</Link>
      </PageHeader>
      <form className="row card" method="get">
        <Field label="Statut">
          <select name="status" defaultValue={status ?? ''}>
            <option value="">Tous</option>
            {INCIDENT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </Field>
        <Field label="Gravité">
          <select name="severity" defaultValue={severity ?? ''}>
            <option value="">Toutes</option>
            {INCIDENT_SEVERITIES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </Field>
        <Field label="Catégorie">
          <select name="category" defaultValue={category ?? ''}>
            <option value="">Toutes</option>
            {Object.entries(INCIDENT_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Filtrer</SubmitButton>
      </form>
      <IncidentTable items={items} />
      <Pager path="/incidents" query={{ status, severity, category }} take={take} skip={skip} count={items.length} />
    </>
  );
}
