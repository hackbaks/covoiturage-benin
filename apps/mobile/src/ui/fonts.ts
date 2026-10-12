import { Geist_400Regular, Geist_600SemiBold, Geist_700Bold } from '@expo-google-fonts/geist';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { setCustomFontsLoaded } from './theme';

/**
 * Charge les polices du design system (Geist pour les titres, JetBrains Mono pour le corps).
 * L'application ne les attend jamais pour s'afficher : en cas d'échec ou de lenteur, la police système sert de repli.
 */
export function useDesignFonts(): boolean {
  const [loaded] = useFonts({
    Geist_400Regular,
    Geist_600SemiBold,
    Geist_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });
  useEffect(() => {
    setCustomFontsLoaded(loaded);
  }, [loaded]);
  return loaded;
}
