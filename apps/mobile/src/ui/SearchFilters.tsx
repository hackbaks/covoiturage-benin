import { useState } from 'react';
import { activeFilterCount, EMPTY_FILTERS, FilterDraft, filterError, SortKey } from '../lib/search';
import { filterToMode, MODE_FILTER_OPTIONS, modeToFilter, type ModeFilter } from '../search/mode';
import { Toggle } from './extras';
import { Banner, Body, Button, Card, Chips, H2, TextField } from './kit';

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'relevance', label: 'Meilleure compatibilité' },
  { value: 'price', label: 'Prix' },
  { value: 'time', label: 'Heure' },
];
const RATINGS = [{ value: 0, label: 'Toutes' }, { value: 3, label: '3 ★ et +' }, { value: 4, label: '4 ★ et +' }, { value: 4.5, label: '4,5 ★ et +' }];

/** Tri et filtres de la recherche (prix, note minimale, véhicule, vérifiés seulement, heure d'arrivée). */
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
    <Card accessibilityLabel="Tri et filtres">
      <Body>Trier par</Body>
      <Chips options={SORTS} value={value.sort} onChange={(sort) => onApply({ ...value, sort })} label="Trier par" />
      <Body>Mode de réservation</Body>
      <Chips options={MODE_FILTER_OPTIONS} value={modeToFilter(value.bookingMode)} onChange={(m: ModeFilter) => onApply({ ...value, bookingMode: filterToMode(m) })} label="Mode de réservation" />
      <Button title={open ? 'Masquer les filtres' : count ? `Filtres (${count})` : 'Filtres'} variant="secondary" onPress={() => { setDraft(value); setOpen(!open); }} />
      {open && (
        <>
          <H2>Filtres</H2>
          <TextField label="Prix minimal (FCFA)" value={draft.minFare} onChangeText={(minFare) => set({ minFare })} keyboardType="number-pad" />
          <TextField label="Prix maximal (FCFA)" value={draft.maxFare} onChangeText={(maxFare) => set({ maxFare })} keyboardType="number-pad" />
          <Body>Note minimale du conducteur</Body>
          <Chips options={RATINGS} value={draft.minRating ?? 0} onChange={(v) => set({ minRating: v || null })} label="Note minimale" />
          <TextField label="Marque du véhicule" value={draft.vehicleBrand} onChangeText={(vehicleBrand) => set({ vehicleBrand })} maxLength={40} />
          <TextField label="Couleur du véhicule" value={draft.vehicleColor} onChangeText={(vehicleColor) => set({ vehicleColor })} maxLength={30} />
          <TextField label="Arriver avant (HH:MM)" value={draft.arriveBefore} onChangeText={(arriveBefore) => set({ arriveBefore })} keyboardType="numbers-and-punctuation" placeholder="08:30" hint="Heure du Bénin, le jour du départ." />
          <Toggle label="Identité vérifiée seulement" value={draft.verifiedOnly} onChange={(verifiedOnly) => set({ verifiedOnly })} />
          {error && <Banner>{error}</Banner>}
          <Button title="Appliquer les filtres" onPress={apply} />
          <Button title="Réinitialiser" variant="quiet" onPress={() => { setDraft({ ...EMPTY_FILTERS, sort: value.sort }); onApply({ ...EMPTY_FILTERS, sort: value.sort }); setError(null); }} />
        </>
      )}
    </Card>
  );
}
