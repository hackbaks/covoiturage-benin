import { Tabs } from 'expo-router';
import { Car, House, Ticket, UserRound, type LucideIcon } from 'lucide-react-native';
import { ColorValue } from 'react-native';
import { useFontSet, useTheme } from '../../src/ui/theme';
import { TabBarButton } from '../../src/ui/TabBarButton';

/** Icônes Lucide des onglets (traits fins), masquées aux lecteurs d'écran : l'étiquette de l'onglet suffit. */
const icon = (Icon: LucideIcon) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon size={22} color={color as string} strokeWidth={focused ? 2.25 : 1.75} importantForAccessibility="no" />;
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
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icon(House) }} />
      <Tabs.Screen name="bookings" options={{ title: 'Réservations', tabBarIcon: icon(Ticket) }} />
      <Tabs.Screen name="drive" options={{ title: 'Conduire', tabBarIcon: icon(Car) }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon(UserRound) }} />
    </Tabs>
  );
}
