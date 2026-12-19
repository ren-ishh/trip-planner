import { Tabs } from 'expo-router';
import { Icon } from '@/components/Wayfinder';
import { colors as c, typography } from '@/theme/tokens';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.onSurfaceMuted,
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.borderSubtle,
          borderTopWidth: 1,
          elevation: 0,
        },
        tabBarLabelStyle: { fontFamily: typography.labelSm.fontFamily, fontSize: 12 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trips',
          tabBarIcon: ({ focused }) => (
            <Icon name="luggage" color={focused ? c.primary : c.onSurfaceMuted} size={24} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarIcon: ({ focused }) => (
            <Icon name="explore" color={focused ? c.primary : c.onSurfaceMuted} size={24} />
          ),
        }}
      />
      <Tabs.Screen
        name="vault"
        options={{
          title: 'Vault',
          tabBarIcon: ({ focused }) => (
            <Icon name="bookmark" color={focused ? c.primary : c.onSurfaceMuted} size={24} />
          ),
        }}
      />
      <Tabs.Screen
        name="checklist"
        options={{
          title: 'Checklist',
          tabBarIcon: ({ focused }) => (
            <Icon name="check" color={focused ? c.primary : c.onSurfaceMuted} size={24} />
          ),
        }}
      />
    </Tabs>
  );
}
