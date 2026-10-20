import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { listCountries } from '../src/api/stage8-passenger-a';
import { COUNTRY_SELECTION_SUPPORTED, countryLine } from '../src/booking/countries';
import { Icon } from '../src/ui/components';
import { Banner, Body, Button, Card, Empty, H1, Screen } from '../src/ui/kit';
import { QueryView } from '../src/ui/QueryView';
import { Text } from '../src/ui/Text';
import { space, useTheme } from '../src/ui/theme';

/** Choix du pays : liste des pays ouverts (nom + devise). Lecture seule tant que l'API ne permet pas d'enregistrer le choix. */
export default function Country() {
  const t = useTheme();
  const query = useQuery({ queryKey: ['countries'], queryFn: listCountries, staleTime: 5 * 60_000 });
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <Screen>
      <H1>Choisir mon pays</H1>
      <Body muted>Pays où le service est ouvert.</Body>
      <QueryView query={query}>
        {(countries) =>
          countries.length === 0 ? (
            <Empty title="Aucun pays ouvert" text="Aucun pays n’est ouvert pour le moment." />
          ) : (
            <View style={{ gap: space.sm }}>
              {countries.map((c) => {
                const on = selected === c.id;
                return (
                  <Card key={c.id} onPress={() => setSelected(c.id)} accessibilityLabel={`${countryLine(c)}${on ? ', sélectionné' : ''}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{c.name}</Text>
                        <Text style={{ color: t.muted, fontSize: 13 }}>Devise : {c.currencyCode}</Text>
                      </View>
                      <Icon name={on ? 'check-circle' : 'circle'} size={22} color={on ? t.primary : t.muted} />
                    </View>
                  </Card>
                );
              })}
            </View>
          )
        }
      </QueryView>
      {!COUNTRY_SELECTION_SUPPORTED && <Banner tone="warn">Le changement de pays n’est pas encore disponible dans l’application.</Banner>}
      <Button title="Continuer" onPress={() => undefined} disabled={!COUNTRY_SELECTION_SUPPORTED || !selected} />
    </Screen>
  );
}
