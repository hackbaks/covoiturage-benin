'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { FLASH_COOKIE } from '@/lib/flash';

/**
 * Affiche le message, l'efface du navigateur (cookie à usage unique) et le masque dès que l'on change de page.
 * Nécessaire car la mise en page est conservée d'une page à l'autre : sans cela, un message resterait affiché.
 */
export function FlashView({ type, text }: { type: 'ok' | 'err'; text: string }) {
  const pathname = usePathname();
  const first = useRef(pathname);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    document.cookie = `${FLASH_COOKIE}=; Max-Age=0; Path=/; SameSite=Strict`;
  }, []);

  useEffect(() => {
    if (pathname !== first.current) setHidden(true);
  }, [pathname]);

  if (hidden) return null;
  return (
    <div className={`flash ${type}`} role={type === 'err' ? 'alert' : 'status'}>
      {text}
    </div>
  );
}
