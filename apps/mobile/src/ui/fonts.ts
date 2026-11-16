import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { setCustomFontsLoaded } from './theme';

/**
 * Charge la police du design system (Inter, un fichier par graisse).
 * L'application ne l'attend jamais pour s'afficher : en cas d'échec ou de lenteur, la police système sert de repli.
 */
export function useDesignFonts(): boolean {
  const [loaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  useEffect(() => {
    setCustomFontsLoaded(loaded);
  }, [loaded]);
  return loaded;
}
