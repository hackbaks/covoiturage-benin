import { useQuery } from '@tanstack/react-query';
import { getFarePolicy, getMeV2, listActiveCountries, listOpenCorridors } from '../api';
import { pickCountry } from './policy';

/**
 * Pays du conducteur (`GET /me`, ou celui du trajet en modification), plafond de prix et corridors ouverts. Tout est
 * facultatif : si une route échoue, le formulaire reste utilisable (prix libre côté écran, l'API fait foi et renvoie
 * l'erreur de dépassement).
 */
export function useTripPolicy(tripCountryId?: string | null) {
  const me = useQuery({ queryKey: ['me'], queryFn: getMeV2, staleTime: 60_000, retry: false });
  const countries = useQuery({ queryKey: ['countries'], queryFn: () => listActiveCountries(), staleTime: 10 * 60_000, retry: false });
  const country = pickCountry(countries.data, tripCountryId ?? me.data?.countryId);
  const policy = useQuery({ queryKey: ['fare-policy', country?.id], queryFn: () => getFarePolicy(country!.id), enabled: !!country, staleTime: 10 * 60_000, retry: false });
  const corridors = useQuery({ queryKey: ['corridors', country?.id], queryFn: () => listOpenCorridors(country!.id), enabled: !!country, staleTime: 10 * 60_000, retry: false });
  return { me: me.data, country, policy: policy.data, corridors: corridors.data };
}
