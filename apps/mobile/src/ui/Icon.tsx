import { Feather } from '@expo/vector-icons';
import { useTheme } from './theme';

export type IconName = keyof typeof Feather.glyphMap;

/** Icône du jeu Feather (contour, une seule famille dans toute l'application). Décorative : le sens vient du texte voisin. */
export function Icon({ name, size = 18, color }: { name: IconName; size?: number; color?: string }) {
  const t = useTheme();
  return <Feather name={name} size={size} color={color ?? t.text} accessible={false} importantForAccessibility="no" />;
}
