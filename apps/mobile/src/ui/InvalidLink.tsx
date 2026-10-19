import { router, useLocalSearchParams } from 'expo-router';
import type { ComponentType } from 'react';
import { requireUuidParam } from '../lib/ids';
import { Banner, Body, Button, H1, Screen } from './kit';

/** Écran affiché quand un lien profond porte un identifiant invalide : aucun appel d'API n'est fait. */
export function InvalidLink() {
  return (
    <Screen>
      <H1>Lien invalide</H1>
      <Banner tone="bad">Ce lien est incorrect ou incomplet.</Banner>
      <Body>Retourne à l’écran précédent ou à l’accueil.</Body>
      <Button title="Retour" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </Screen>
  );
}

/**
 * Protège un écran dont la route porte des identifiants : `required` doivent être des UUID, `optional` aussi
 * lorsqu'ils sont présents. Sinon « Lien invalide », sans rendre l'écran (donc sans requête).
 */
export function withUuidParams(Screen: ComponentType, required: string[], optional: string[] = []): ComponentType {
  function Guarded() {
    const params = useLocalSearchParams<Record<string, string | string[]>>();
    const bad =
      required.some((k) => requireUuidParam(params[k]) === null) ||
      optional.some((k) => params[k] !== undefined && params[k] !== '' && requireUuidParam(params[k]) === null);
    return bad ? <InvalidLink /> : <Screen />;
  }
  Guarded.displayName = `Guarded(${Screen.displayName ?? Screen.name ?? 'Screen'})`;
  return Guarded;
}
