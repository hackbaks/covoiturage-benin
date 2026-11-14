import type { Metadata } from 'next';
import { SearchForm } from '@/components/search/SearchForm';

export const metadata: Metadata = { title: 'Rechercher un trajet', robots: { index: false } };

export default function SearchPage() {
  return <SearchForm />;
}
