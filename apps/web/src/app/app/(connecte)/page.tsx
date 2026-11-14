import type { Metadata } from 'next';
import { HomeView } from '@/components/home/HomeView';

export const metadata: Metadata = { title: 'Accueil', robots: { index: false } };

export default function AppHomePage() {
  return <HomeView />;
}
