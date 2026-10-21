import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { apiErrorMessage } from '../src/api';
import { getMeV2, listCountries, updateMyCountry } from '../src/api/stage8-passenger-a';
import { countryLine } from '../src/booking/countries';
import { Icon } from '../src/ui/components';
import { Banner, Body, Button, Card, Empty, PageTitle, Screen } from '../src/ui/kit';
import { QueryView } from '../src/ui/QueryView';
import { Text } from '../src/ui/Text';
import { space, useTheme } from '../src/ui/theme';

/** Choix du pays : pays ouverts (nom + devise). Le choix est enregistré sur le profil ; il n'est pas rétroactif. */
export default function Country() {
  const t = useTheme();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['countries'], queryFn: listCountries, staleTime: 5 * 60_000 });
  const me = useQuery({ queryKey: ['me'], queryFn: getMeV2 });
  const [selected, setSelected] = useState<string | null>(null);
  const current = me.data?.countryId ?? null;
  const chosen = selected ?? current;
  const save = useMutation({
    mutationFn: (countryId: string) => updateMyCountry(countryId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['me'] });
      router.back();
    },
  });

  return (
    <Screen>
      <PageTitle eyebrow="Compte">Choisir mon pays</PageTitle>
      <Body muted>Pays où le service est ouvert. Ce choix ne change pas tes trajets et réservations existants.</Body>
      <QueryView query={query}>
        {(countries) =>
          countries.length === 0 ? (
            <Empty title="Aucun pays ouvert" text="Aucun pays n’est ouvert pour le moment." />
          ) : (
            <View style={{ gap: space.sm }}>
              {countries.map((c) => {
                const on = chosen === c.id;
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
      {save.isError && <Banner>{apiErrorMessage(save.error)}</Banner>}
      <Button
        title="Continuer"
        loading={save.isPending}
        disabled={!chosen}
        onPress={() => {
          if (!chosen) return;
          if (chosen === current) router.back();
          else save.mutate(chosen);
        }}
      />
    </Screen>
  );
}
