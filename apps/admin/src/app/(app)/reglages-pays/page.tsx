import Link from 'next/link';
import type { Metadata } from 'next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CountryPicker, LoadError, SettingFields } from '@/components/Stage8ConfigViews';
import { SectionTabs } from '@/components/SectionTabs';
import { Card, KeyValue, PageHeader, one } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { REASON_RULES } from '@/lib/reason';
import { CFG, type CountrySettingRow } from '@/lib/stage8-config-api';
import { COUNTRY_SETTINGS, describeSettingValue, parseSettingSection, SETTING_SECTIONS } from '@/lib/stage8-config-logic';
import { loadCountries, pickCountry } from '@/lib/stage8-config-server';
import { clearCountrySetting, saveCountrySetting } from './actions';

export const metadata: Metadata = { title: 'Réglages par pays' };

interface FarePolicy { enabled: boolean; perKmXof: number | null; marginPct: number; corridorsRequired?: boolean }

/** A6 — réglages propres à un pays. Chaque changement passe par une confirmation avec motif obligatoire. */
export default async function CountrySettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const countries = await loadCountries();
  if (!countries.ok || !countries.data) return <LoadError message={countries.error ?? 'Pays indisponibles.'} />;
  const country = pickCountry(countries.data, one(sp.pays));
  if (!country) return <><PageHeader title="Réglages par pays" /><p className="empty">Aucun pays : ajoutez-en un d’abord.</p></>;
  const section = parseSettingSection(one(sp.section));
  const [stored, fare] = await Promise.all([api<CountrySettingRow[]>(CFG.countrySettings(country.id)), api<FarePolicy>(CFG.farePolicy(country.id))]);
  const own = new Map((stored.data ?? []).map((s) => [s.key, s]));
  const tabs = SETTING_SECTIONS.map((s) => ({ href: `/reglages-pays?pays=${country.id}&section=${s.id}`, label: s.label }));
  const current = `/reglages-pays?pays=${country.id}&section=${section}`;

  /** Valeur en vigueur : réglage propre au pays, sinon la politique publique du pays si elle la porte, sinon la valeur par défaut du serveur. */
  const effective = (key: string): { value: unknown; origin: string } => {
    const row = own.get(key);
    if (row) return { value: row.value, origin: `propre au pays · modifié le ${formatDateTime(row.updatedAt)}` };
    if (key === 'fare.cap' && fare.data) return { value: { enabled: fare.data.enabled, perKmXof: fare.data.perKmXof, marginPct: fare.data.marginPct }, origin: 'valeur par défaut' };
    if (key === 'corridors.required' && typeof fare.data?.corridorsRequired === 'boolean') return { value: fare.data.corridorsRequired, origin: 'valeur par défaut' };
    return { value: undefined, origin: 'valeur par défaut du serveur (non affichée par l’API)' };
  };

  return (
    <>
      <PageHeader title="Réglages par pays" subtitle={`Pays : ${country.name}`}>
        <Link className="btn" href={`/pieces-exigees?pays=${country.id}`} prefetch={false}>Pièces exigées</Link>
      </PageHeader>
      <CountryPicker countries={countries.data} current={country.id} path="/reglages-pays" extra={{ section }} />
      <SectionTabs tabs={tabs} current={current} label="Sections de réglages" />
      {!stored.ok && <LoadError message={stored.error ?? 'Réglages indisponibles.'} />}
      {COUNTRY_SETTINGS.filter((d) => d.section === section).map((def) => {
        const eff = effective(def.key);
        const hasOwn = own.has(def.key);
        return (
          <Card key={def.key} title={def.label}>
            <p className="muted small">{def.help}</p>
            <KeyValue items={[['Valeur en vigueur', describeSettingValue(def.key, eff.value)], ['Origine', eff.origin]]} />
            <div className="row" style={{ marginTop: 'var(--space-3)' }}>
              <ConfirmDialog
                trigger="Modifier"
                title={`Modifier : ${def.label} (${country.name})`}
                confirmLabel="Enregistrer"
                action={saveCountrySetting}
                fields={{ countryId: country.id, key: def.key }}
                reasonRule={REASON_RULES.review}
                consequence={<p>Le réglage s’applique à {country.name} seulement, dans la minute qui suit.</p>}
              >
                <SettingFields def={def} value={eff.value} />
              </ConfirmDialog>
              {hasOwn && (
                <ConfirmDialog
                  trigger="Revenir à la valeur par défaut"
                  title={`Réinitialiser : ${def.label} (${country.name})`}
                  variant="danger"
                  confirmLabel="Réinitialiser"
                  action={clearCountrySetting}
                  fields={{ countryId: country.id, key: def.key }}
                  reasonRule={REASON_RULES.review}
                  consequence={<p>Le réglage propre à {country.name} est supprimé : la valeur par défaut s’applique de nouveau.</p>}
                />
              )}
            </div>
          </Card>
        );
      })}
    </>
  );
}
