import { api } from './api';
import { EP } from './endpoints';
import { EP8 } from './stage8-verif-endpoints';
import type { AdminRole } from './roles';

/** Rôle de l'administrateur connecté (pour n'afficher que les actions permises) ; `null` si l'API ne répond pas. */
export async function currentRole(): Promise<AdminRole | null> {
  const me = await api<{ role: AdminRole }>(EP.me);
  return me.ok ? (me.data?.role ?? null) : null;
}

export interface CountryOption {
  id: string;
  name: string;
}

/** Pays ouverts (liste publique) : sert au filtre et à la colonne « Pays ». Une panne donne une liste vide, sans bloquer la page. */
export async function loadCountries(): Promise<CountryOption[]> {
  const r = await api<{ id: string; name: string }[]>(EP8.countries);
  return r.ok && Array.isArray(r.data) ? r.data.map((c) => ({ id: c.id, name: c.name })) : [];
}
