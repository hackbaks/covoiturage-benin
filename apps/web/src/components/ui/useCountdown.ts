'use client';

import { useEffect, useState } from 'react';
import { remainingMs } from '@/lib/countdown';

/** Temps restant avant une échéance, rafraîchi chaque seconde (null sans échéance). Jumeau de useCountdown du mobile. */
export function useCountdown(expiresAt: string | null | undefined): number | null {
  const [ms, setMs] = useState(() => remainingMs(expiresAt));
  useEffect(() => {
    setMs(remainingMs(expiresAt));
    if (!expiresAt) return;
    const id = setInterval(() => setMs(remainingMs(expiresAt)), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return ms;
}
