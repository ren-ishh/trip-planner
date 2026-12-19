import { syncGroup } from '@/services/group';
import { useEffect } from 'react';
import { refreshConnection, refreshIfStale, useConnection } from '@/services/connection';
import { Tabs, router, useLocalSearchParams } from 'expo-router';
import { AppState, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '@/components/ActionButton';
import { EmptyState, IconButton, Tap, Txt, ui } from '@/components/Wayfinder';
import { TripContext } from '@/components/TripContext';
import { useTripStore } from '@/store/tripStore';
import { shortRange } from '@/utils/dateHelpers';
import { colors as c } from '@/theme/tokens';

const TABS = ['Places', 'Timeline', 'Travel', 'Transport', 'Stays', 'Map'] as const;

function ScrollableSegmentedTabs({
  active,
  select,
}: {
  active: number;
  select: (index: number) => void;
}) {
  return (
    <ScrollView
      style={{ flexGrow: 0, marginHorizontal: 14, marginBottom: 10, borderRadius: 26 }}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: 4,
        paddingVertical: 4,
        gap: 2,
        backgroundColor: c.stoneTrack,
        borderRadius: 28,
        alignItems: 'center',
      }}
    >
      {TABS.map((label, i) => (
        <Tap
          key={label}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === active }}
          style={{ minWidth: 68 }}
          onPress={() => select(i)}
        >
          <View
            style={{
              backgroundColor: i === active ? c.surface : c.stoneTrack,
              minHeight: 40,
              minWidth: 70,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 10,
            }}
          >
            <Txt kind="labelMd" style={i !== active && ui.muted} numberOfLines={1}>
              {label}
            </Txt>
          </View>
        </Tap>
      ))}
    </ScrollView>
  );
}

export default function TripLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, checking } = useConnection();
  const plan = useTripStore((s) => s.plans.find((p) => p.trip.id === id));
  const { error, clear } = useTripStore();
  useEffect(() => {
    if (!id) return;
    const refresh = () => {
      if (AppState.currentState === 'active') void syncGroup(id);
    };
    refresh();
    const sub = AppState.addEventListener('change', refresh);
    const timer = setInterval(refresh, 20000);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [id]);
  useEffect(() => {
    if (!plan) return;
    const timer = setTimeout(() => void syncGroup(id), 1800);
    return () => clearTimeout(timer);
  }, [id, plan]);
  function home() {
    router.dismissTo('/');
  }
  if (!plan)
    return (
      <SafeAreaView style={ui.page}>
        <EmptyState
          icon="luggage"
          title="Trip unavailable"
          detail="This trip isn’t saved on this device."
        >
          <ActionButton label="My Trips" onPress={home} />
        </EmptyState>
      </SafeAreaView>
    );
  const { trip } = plan;
  return (
    <TripContext.Provider value={plan}>
      <SafeAreaView style={ui.page}>
        <View
          style={[ui.row, { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 12 }]}
        >
          <IconButton name="arrow_back" label="My Trips" onPress={home} />
          <Tap
            style={[ui.flex, { gap: 3, alignItems: 'flex-start' }]}
            accessibilityLabel={
              trip.title +
              ', ' +
              shortRange(trip.startDate, trip.endDate) +
              ', last check ' +
              status
            }
            accessibilityHint="Check the connection again"
            onPress={() => void refreshConnection()}
          >
            <Txt kind="headlineMd" numberOfLines={1}>
              {trip.title}
            </Txt>
            <Txt kind="labelSm">
              {shortRange(trip.startDate, trip.endDate)} ·{' '}
              <Txt kind="labelSm" style={status === 'Online' && !checking ? ui.sage : ui.muted}>
                {checking ? 'Checking…' : status === 'Online' ? 'Last check online' : status}
              </Txt>
            </Txt>
          </Tap>
          <IconButton
            plain
            name="edit"
            label="Edit trip"
            onPress={() => router.push({ pathname: '/trip/new', params: { edit: id } })}
          />
        </View>
        {error && (
          <Tap style={{ marginHorizontal: 20 }} onPress={clear}>
            <Txt style={ui.accent}>{error}</Txt>
          </Tap>
        )}
        <Tabs
          backBehavior="none"
          screenOptions={{ headerShown: false, tabBarPosition: 'top', sceneStyle: ui.page }}
          tabBar={({ state, navigateToTab }) => (
            <ScrollableSegmentedTabs
              active={state.index}
              select={(i) => {
                navigateToTab(state.routes[i].key);
                refreshIfStale();
              }}
            />
          )}
        >
          <Tabs.Screen name="places" />
          <Tabs.Screen name="timeline" />
          <Tabs.Screen name="travel" />
          <Tabs.Screen name="transport" />
          <Tabs.Screen name="stays" />
          <Tabs.Screen name="map" />
        </Tabs>
      </SafeAreaView>
    </TripContext.Provider>
  );
}
