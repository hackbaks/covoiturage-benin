import { Text } from './Text';
import { eyebrowStyle, useFontSet, useTheme } from './theme';

/**
 * Étiquette « eyebrow » (maquettes Figma) : petites majuscules espacées au-dessus d'un titre d'écran ou d'un groupe.
 * Seul rôle typographique où les majuscules sont permises. Le contenu est toujours court et réel (« Trajet », « Réservation »…) ;
 * la mise en capitales est faite par le style, le texte reste celui fourni (lecteurs d'écran inclus).
 */
export function Eyebrow({ children }: { children: string }) {
  const t = useTheme();
  const f = useFontSet();
  return (
    <Text style={{ ...eyebrowStyle, color: t.muted, textTransform: 'uppercase', fontWeight: '600', fontFamily: f.eyebrow }} numberOfLines={1}>
      {children}
    </Text>
  );
}
