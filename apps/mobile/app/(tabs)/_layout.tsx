import { Tabs } from 'expo-router';
import { ColorValue } from 'react-native';
import { Icon, type IconName } from '../../src/ui/components';
import { headerShadowStyle, tabBarShadowStyle, textSize, useFontSet, useTheme } from '../../src/ui/theme';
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
        // Fond de la page + très légère ombre vers le haut (jeton headerShadow), sans filet ni flou.
        tabBarStyle: { backgroundColor: t.bg, borderTopWidth: 0, minHeight: 56, ...tabBarShadowStyle },
        tabBarButton: (props) => <TabBarButton {...props} />,
        tabBarLabelStyle: f.custom ? { fontSize: textSize.eyebrow, fontFamily: f.eyebrow } : { fontSize: textSize.eyebrow, fontWeight: '600' },
        headerTitleStyle: f.custom ? { fontFamily: f.heading, fontSize: 18 } : { fontSize: 18 },
        // En-tête : fond de la page, très légère ombre (jeton headerShadow), titre en Geist.
        headerStyle: { backgroundColor: t.bg, borderBottomWidth: 0, ...headerShadowStyle },
        headerTintColor: t.text,
        headerShadowVisible: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="bookings" options={{ title: 'Réservations', tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="drive" options={{ title: 'Conduire', tabBarIcon: icon('truck') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('user') }} />
    </Tabs>
  );
}
