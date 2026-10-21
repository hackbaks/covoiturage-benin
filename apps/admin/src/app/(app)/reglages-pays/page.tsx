import Link from 'next/link';
import type { Metadata } from 'next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CountryPicker, LoadError, SettingFields, SettingStatus } from '@/components/Stage8ConfigViews';
import { SectionTabs } from '@/components/SectionTabs';
import { Card, PageHeader, one } from '@/components/ui';
import { api } from '@/lib/api';
import { REASON_RULES } from '@/lib/reason';
import { CFG, type CountrySettingRow, type EffectiveSettings } from '@/lib/stage8-config-api';
import { COUNTRY_SETTINGS, parseSettingSection, SETTING_SECTIONS } from '@/lib/stage8-config-logic';
import { loadCountries, pickCountry } from '@/lib/stage8-config-server';
import { clearCountrySetting, saveCountrySetting } from './actions';

export const metadata: Metadata = { title: 'Réglages par pays' };

/** A6 — réglages propres à un pays. Chaque changement passe par une confirmation avec motif obligatoire. */
export default async function CountrySettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const countries = await loadCountries();
  if (!countries.ok || !countries.data) return <LoadError message={countries.error ?? 'Pays indisponibles.'} />;
  const country = pickCountry(countries.data, one(sp.pays));
  if (!country) return <><PageHeader title="Réglages par pays" /><p className="empty">Aucun pays : ajoutez-en un d’abord.</p></>;
  const section = parseSettingSection(one(sp.section));
  const [stored, eff] = await Promise.all([api<CountrySettingRow[]>(CFG.countrySettings(country.id)), api<EffectiveSettings>(CFG.countrySettingsEffective(country.id))]);
  const own = new Map((stored.data ?? []).map((s) => [s.key, s]));
  const effective = eff.data?.effective ?? {};
  const tabs = SETTING_SECTIONS.map((s) => ({ href: `/reglages-pays?pays=${country.id}&section=${s.id}`, label: s.label }));
  const current = `/reglages-pays?pays=${country.id}&section=${section}`;

  return (
    <>
      <PageHeader title="Réglages par pays" subtitle={`Pays : ${country.name}`}>
        <Link className="btn" href={`/pieces-exigees?pays=${country.id}`} prefetch={false}>Pièces exigées</Link>
      </PageHeader>
      <CountryPicker countries={countries.data} current={country.id} path="/reglages-pays" extra={{ section }} />
      <SectionTabs tabs={tabs} current={current} label="Sections de réglages" />
      {!stored.ok && <LoadError message={stored.error ?? 'Réglages indisponibles.'} />}
      {!eff.ok && <LoadError message={eff.error ?? 'Valeurs en vigueur indisponibles.'} />}
      {COUNTRY_SETTINGS.filter((d) => d.section === section).map((def) => {
        const entry = effective[def.key];
        const hasOwn = entry ? entry.origin === 'country' : own.has(def.key);
        return (
          <Card key={def.key} title={def.label}>
            <p className="muted small">{def.help}</p>
            <SettingStatus def={def} entry={entry} updatedAt={own.get(def.key)?.updatedAt} />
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
                <SettingFields def={def} value={entry?.value ?? own.get(def.key)?.value} />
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
