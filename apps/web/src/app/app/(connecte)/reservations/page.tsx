import type { Metadata } from 'next';
import { BookingsList } from '@/components/bookings/BookingsList';

export const metadata: Metadata = { title: 'Mes réservations', robots: { index: false } };

export default function BookingsPage() {
  return <BookingsList />;
}
