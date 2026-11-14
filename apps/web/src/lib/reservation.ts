import { formatXof } from './format';

/** Message clair pour l'ajustement du paiement après un changement de places (mêmes termes que le mobile). */
export function adjustmentMessage(adj: { deltaXof: number; handled: boolean } | null): string {
  if (!adj || adj.deltaXof === 0) return 'Nombre de places modifié.';
  const amount = formatXof(Math.abs(adj.deltaXof));
  const what = adj.deltaXof > 0 ? `un complément de ${amount} est dû` : `${amount} te seront remboursés`;
  return `Nombre de places modifié : ${what}.${adj.handled ? '' : ' L’ajustement du paiement sera traité par l’équipe.'}`;
}

type ShareNav = { share?: (data: { text: string }) => Promise<void>; clipboard?: { writeText: (t: string) => Promise<void> } };

export type ShareResult = 'shared' | 'copied' | 'cancelled';

/**
 * Partage d'un lien de suivi de trajet : feuille de partage du téléphone si elle existe, sinon copie dans le presse-papiers.
 * Fermer la feuille de partage n'est pas une erreur. Lève une erreur seulement si rien ne marche.
 */
export async function shareText(text: string, nav: ShareNav | undefined = typeof navigator === 'undefined' ? undefined : navigator): Promise<ShareResult> {
  if (nav?.share) {
    try {
      await nav.share({ text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // la feuille de partage a échoué : on tente la copie
    }
  }
  if (nav?.clipboard) {
    await nav.clipboard.writeText(text);
    return 'copied';
  }
  throw new Error('Partage impossible sur cet appareil. Copie le lien manuellement.');
}
