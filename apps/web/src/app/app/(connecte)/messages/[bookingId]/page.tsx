import type { Metadata } from 'next';
import { Chat } from '@/components/chat/Chat';

export const metadata: Metadata = { title: 'Messages', robots: { index: false } };

export default async function ChatPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  return <Chat bookingId={bookingId} />;
}
