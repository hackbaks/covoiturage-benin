'use client';

import { ButtonLink } from '@/components/ui/controls';
import { DemoBanner } from '@/components/ui/extras';
import { Body, H1, Screen } from '@/components/ui/kit';
import { displayName } from '@/lib/format';
import { useMe } from '@/lib/queries';

/**
 * Accueil (jumeau de app/(tabs)/index.tsx du mobile). Les cartes « prochain trajet », « paiement en attente » et « dossier conducteur »
 * et le bouton « J'ai une place » s'ajoutent avec les écrans vers lesquels elles mènent : aucun lien ne pointe vers une page inexistante.
 */
export function HomeView() {
  const user = useMe().data;
  return (
    <Screen>
      <DemoBanner />
      <H1>Bonjour {displayName(user, '')}</H1>
      <Body muted>Tu vas quelque part ? Ne fais pas forcément le trajet seul.</Body>
      <ButtonLink href="/app/recherche" title="Je cherche une place" />
    </Screen>
  );
}
