import { Tabs } from 'expo-router';
import { ColorValue } from 'react-native';
import { Icon, type IconName } from '../../src/ui/components';
import { useFontSet, useTheme } from '../../src/ui/theme';
import { TabBarButton } from '../../src/ui/TabBarButton';

/** Icône d'onglet : jeu Feather (une seule famille d'icônes), teinte d'accent quand l'onglet est actif. */
const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Icon name={name} size={22} color={String(color)} />;
  };

export default function TabsLayout() {
  const t = useTheme();
  const f = useFontSet();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.muted,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.border, borderTopWidth: 1, minHeight: 56, elevation: 0 },
        tabBarButton: (props) => <TabBarButton {...props} />,
        tabBarLabelStyle: f.custom ? { fontSize: 12, fontFamily: f.bodyMedium } : { fontSize: 12, fontWeight: '600' },
        headerTitleStyle: f.custom ? { fontFamily: f.heading, fontSize: 18 } : { fontSize: 18 },
        headerStyle: { backgroundColor: t.surface },
        headerTintColor: t.text,
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="bookings" options={{ title: 'Réservations', tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="drive" options={{ title: 'Conduire', tabBarIcon: icon('truck') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('user') }} />
    </Tabs>
  );
}
