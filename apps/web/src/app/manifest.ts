import type { MetadataRoute } from 'next';
import { colors } from '@covoiturage/design-system/tokens';
import { SITE_NAME } from '@/lib/site';

/**
 * Manifeste de l'application web installable (PWA). Les couleurs viennent des tokens du design system :
 * un manifeste ne peut pas lire de variables CSS.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: 'Covoiturage',
    description: 'Partage de trajets entre particuliers au Bénin : trouvez un trajet ou publiez le vôtre.',
    lang: 'fr',
    dir: 'ltr',
    id: '/app',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: colors.bg,
    theme_color: colors.accent,
    categories: ['travel', 'transportation'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Rechercher un trajet', url: '/app/recherche' },
      { name: 'Mes réservations', url: '/app/reservations' },
    ],
  };
}
