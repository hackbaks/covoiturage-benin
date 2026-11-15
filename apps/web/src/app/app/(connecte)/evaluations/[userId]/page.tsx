import type { Metadata } from 'next';
import { Ratings } from '@/components/ratings/Ratings';

export const metadata: Metadata = { title: 'Évaluations', robots: { index: false } };

export default async function RatingsPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return <Ratings userId={userId} />;
}
