import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold } from '@expo-google-fonts/geist';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { SourceSerif4_400Regular, SourceSerif4_500Medium, SourceSerif4_700Bold } from '@expo-google-fonts/source-serif-4';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { setCustomFontsLoaded } from './theme';

/**
 * Charge les polices du design system (Geist pour les titres, les chiffres et les étiquettes, Source Serif 4 pour le corps, JetBrains Mono conservée).
 * L'application ne les attend jamais pour s'afficher : en cas d'échec ou de lenteur, la police système sert de repli.
 */
export function useDesignFonts(): boolean {
  const [loaded] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    SourceSerif4_400Regular,
    SourceSerif4_500Medium,
    SourceSerif4_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });
  useEffect(() => {
    setCustomFontsLoaded(loaded);
  }, [loaded]);
  return loaded;
}
