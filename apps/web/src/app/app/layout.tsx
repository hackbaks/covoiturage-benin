import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './app.css';
import './ui.css';

export const metadata: Metadata = { title: { default: 'Covoiturage', template: '%s · Covoiturage' }, robots: { index: false } };

export default function AppLayout({ children }: { children: ReactNode }) {
  return children;
}
