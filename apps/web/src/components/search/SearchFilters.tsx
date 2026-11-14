'use client';

import { useState } from 'react';
import { Button, Chips, TextField } from '@/components/ui/controls';
import { Toggle } from '@/components/ui/extras';
import { Banner, Body, Card, H2 } from '@/components/ui/kit';
import { activeFilterCount, EMPTY_FILTERS, filterError, type FilterDraft, type SortKey } from '@/lib/search';

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'relevance', label: 'Meilleure compatibilité' },
  { value: 'price', label: 'Prix' },
  { value: 'time', label: 'Heure' },
];
const RATINGS = [{ value: 0, label: 'Toutes' }, { value: 3, label: '3 ★ et +' }, { value: 4, label: '4 ★ et +' }, { value: 4.5, label: '4,5 ★ et +' }];

/** Tri et filtres de la recherche (jumeau de SearchFilters du mobile) : prix, note minimale, véhicule, vérifiés seulement, heure d'arrivée. */
export function SearchFilters({ value, onApply }: { value: FilterDraft; onApply: (d: FilterDraft) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const count = activeFilterCount(value);
  const set = (patch: Partial<FilterDraft>) => setDraft((d) => ({ ...d, ...patch }));

  function apply() {
    const problem = filterError(draft);
    if (problem) return setError(problem);
    setError(null);
    onApply(draft);
    setOpen(false);
  }

  return (
    <Card as="section">
      <Body>Trier par</Body>
      <Chips options={SORTS} value={value.sort} onChange={(sort) => onApply({ ...value, sort })} label="Trier par" />
      <Button
        title={open ? 'Masquer les filtres' : count ? `Filtres (${count})` : 'Filtres'}
        variant="secondary"
        aria-expanded={open}
        onClick={() => {
          setDraft(value);
          setOpen(!open);
        }}
      />
      {open ? (
        <>
          <H2>Filtres</H2>
          <TextField label="Prix minimal (FCFA)" value={draft.minFare} onChange={(e) => set({ minFare: e.target.value })} inputMode="numeric" />
          <TextField label="Prix maximal (FCFA)" value={draft.maxFare} onChange={(e) => set({ maxFare: e.target.value })} inputMode="numeric" />
          <Body>Note minimale du conducteur</Body>
          <Chips options={RATINGS} value={draft.minRating ?? 0} onChange={(v) => set({ minRating: v || null })} label="Note minimale" />
          <TextField label="Marque du véhicule" value={draft.vehicleBrand} onChange={(e) => set({ vehicleBrand: e.target.value })} maxLength={40} />
          <TextField label="Couleur du véhicule" value={draft.vehicleColor} onChange={(e) => set({ vehicleColor: e.target.value })} maxLength={30} />
          <TextField label="Arriver avant (HH:MM)" value={draft.arriveBefore} onChange={(e) => set({ arriveBefore: e.target.value })} placeholder="08:30" hint="Heure du Bénin, le jour du départ." />
          <Toggle label="Identité vérifiée seulement" value={draft.verifiedOnly} onChange={(verifiedOnly) => set({ verifiedOnly })} />
          {error ? <Banner>{error}</Banner> : null}
          <Button title="Appliquer les filtres" onClick={apply} />
          <Button
            title="Réinitialiser"
            variant="quiet"
            onClick={() => {
              setDraft({ ...EMPTY_FILTERS, sort: value.sort });
              onApply({ ...EMPTY_FILTERS, sort: value.sort });
              setError(null);
            }}
          />
        </>
      ) : null}
    </Card>
  );
}
