import type { ReactNode } from 'react';
import '../app/app.css';
import '../app/ui.css';

/** Habillage de la page hors ligne : celui de l'application (sans en-tête ni pied de page du site), servie par le service worker. */
export default function OfflineLayout({ children }: { children: ReactNode }) {
  return <div className="login-shell">{children}</div>;
}
