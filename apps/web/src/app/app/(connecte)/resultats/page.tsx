import type { Metadata } from 'next';
import { ResultsView } from '@/components/search/ResultsView';

export const metadata: Metadata = { title: 'Résultats', robots: { index: false } };

export default async function ResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  // Une valeur répétée (?at=a&at=b) est ignorée : seule la première compte (l'adresse est modifiable par l'utilisateur).
  const query = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return <ResultsView query={query} />;
}
