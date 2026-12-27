import { syncGroup } from '@/services/group';
import { useEffect } from 'react';
import { refreshConnection, refreshIfStale, useConnection } from '@/services/connection';
import { Tabs, router, useLocalSearchParams } from 'expo-router';
import { AppState, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '@/components/ActionButton';
import { EmptyState, IconButton, Tap, Txt, ui } from '@/components/Wayfinder';
import { GlassBackground } from '@/components/GlassSurface';
import { TripContext } from '@/components/TripContext';
import { useTripStore } from '@/store/tripStore';
import { dayCount, shortRange } from '@/utils/dateHelpers';
import { groupReadiness } from '@/services/groupReadiness';
import { colors as c } from '@/theme/tokens';

const TABS = ['Plan', 'Places', 'Timeline', 'Travel', 'Transport', 'Stays', 'Map'] as const;

function ScrollableSegmentedTabs({
  active,
  select,
}: {
  active: number;
  select: (index: number) => void;
}) {
  if (active === 0) return null;
  return (
    <View
      style={{
        marginHorizontal: 14,
        marginBottom: 10,
        borderRadius: 28,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: c.borderSubtle,
        backgroundColor: c.sand,
        ...(Platform.OS === 'web' ? { maxWidth: 680, width: '94%', alignSelf: 'center' } : {}),
      }}
    >
      <GlassBackground rounded />
      <ScrollView
        style={{ flexGrow: 0 }}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 4,
          paddingVertical: 4,
          gap: 2,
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
                backgroundColor: i === active ? c.surface : 'transparent',
                borderWidth: i === active ? 1 : 0,
                borderColor: c.borderSubtle,
                minHeight: 44,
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
    </View>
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
  const readiness = groupReadiness(plan);
  const pending = readiness.bookings.pending;
  const missing = readiness.transport.missing + readiness.transport.arrivalUnknown + readiness.transport.confirmationMissing + readiness.stays.missing + readiness.stays.datesUncertain + readiness.stays.confirmationMissing + readiness.bookings.stale;
  const label = trip.status === 'active' ? 'Live' : trip.status === 'completed' ? 'Completed' : pending ? pending + ' bookings pending' : trip.status === 'confirmed' && !missing ? 'Ready' : 'Draft';
  const routeLine = [trip.originName, ...trip.destinations.map(d=>d.name+(d.nights?' '+d.nights+'N':''))].join(' → ');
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
              {shortRange(trip.startDate, trip.endDate)}
              {(Platform.OS !== 'web' || status !== 'Online') && (
                <Txt kind="labelSm" style={status === 'Online' && !checking ? ui.sage : ui.muted}>
                  {' · '}{checking ? 'Checking…' : status === 'Online' ? 'Last check online' : status}
                </Txt>
              )}
            </Txt>
          </Tap>
          <IconButton
            plain
            name="edit"
            label="Edit trip"
            onPress={() => router.push({ pathname: '/trip/new', params: { edit: id } })}
          />
        </View>
        <View style={{paddingHorizontal:20,paddingBottom:8,gap:3}}>
          <Txt kind="labelSm" numberOfLines={2}>{routeLine}</Txt>
          <Txt kind="labelSm" style={label === 'Ready' || label === 'Live' ? ui.sage : ui.muted}>
            {dayCount(trip.startDate,trip.endDate)} days · {trip.travelers.adults} adult{trip.travelers.adults===1?'':'s'}{trip.travelers.children?' · '+trip.travelers.children+' children':''}{trip.travelers.seniors?' · '+trip.travelers.seniors+' seniors':''} · {label}
          </Txt>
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
          <Tabs.Screen name="plan" />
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
