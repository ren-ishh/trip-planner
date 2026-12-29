import { Platform, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router';
import { Icon, type IconName } from '@/components/Wayfinder';
import { GlassBackground } from '@/components/GlassSurface';
import { colors as c, typography } from '@/theme/tokens';

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return (
    <View style={{ width: 44, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? c.alertTint : 'transparent', borderWidth: focused ? 1 : 0, borderColor: c.alertBorder }}>
      <Icon name={name} color={focused ? c.accentText : c.onSurfaceMuted} size={20} />
    </View>
  );
}

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  const { fontScale, width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width > 800;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accentText,
        tabBarInactiveTintColor: c.onSurfaceMuted,
        tabBarStyle: {
          height: Math.max(58, 40 + 16 * fontScale) + bottom,
          backgroundColor: 'transparent',
          borderTopColor: c.borderSubtle,
          borderTopWidth: 1,
          elevation: 0,
          ...(Platform.OS === 'web' ? { width: '100%', maxWidth: 800, alignSelf: 'center' } : {}),
          ...(wide ? {
            borderWidth: 1,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            overflow: 'hidden',
          } : {}),
        },
        tabBarBackground: () => <GlassBackground rounded={wide} />,
        tabBarLabelStyle: { fontFamily: typography.labelSm.fontFamily, fontSize: 12, lineHeight: 16 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trips',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="luggage" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="explore" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="vault"
        options={{
          title: 'Vault',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="bookmark" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="checklist"
        options={{
          title: 'Checklist',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="check" focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
