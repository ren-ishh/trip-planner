import { TripShortcuts } from '@/components/TripShortcuts';
import { hasGroup } from '@/services/group';
import { discardTickets } from '@/services/vault';
import { ConnectionButton } from '@/components/ConnectionButton';
import { useCloud } from '@/services/cloud';
import { useState } from 'react';
import { BackupSheet } from '@/components/BackupSheet';
import { router } from 'expo-router';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '@/components/ActionButton';
import { cover } from '@/components/Photo';
import { Icon, IconButton, Sheet, StatusPill, Tap, Txt, ui } from '@/components/Wayfinder';
import { useTripStore } from '@/store/tripStore';
import type { Plan } from '@/store/plan';
import { colors as c } from '@/theme/tokens';
import { diffDays, formatDuration, pluralize, shortRange } from '@/utils/dateHelpers';

function TripCard({ plan, hero, options }: { plan: Plan; hero: boolean; options: () => void }) {
  const { trip, items, summary } = plan;
  const { id, title, originName, destinations, startDate, endDate, travelers } = trip;
  const open = () =>
    router.push({
      pathname: summary ? '/trip/[id]/timeline' : '/trip/[id]/places',
      params: { id },
    });
  const status = trip.status[0].toUpperCase() + trip.status.slice(1);
  const people = [
    pluralize(travelers.adults, 'adult'),
    travelers.children && pluralize(travelers.children, 'child', 'children'),
    travelers.seniors && pluralize(travelers.seniors, 'senior'),
  ]
    .filter(Boolean)
    .join(', ');
  const route = [originName, ...destinations.map((d) => d.name)].join(' → ');
  return (
    <View style={ui.card}>
      <Tap onPress={open} accessibilityLabel={'Open ' + title} style={!hero && styles.compact}>
        <View style={hero ? styles.hero : styles.thumb}>
          <Image
            source={cover(destinations[0].name)}
            style={hero ? { width: '100%', height: '100%' } : styles.thumb}
          />
          {hero && (
            <View style={[styles.overlay, ui.row]}>
              <StatusPill tone={trip.status === 'draft' ? 'stone' : 'sage'} label={status} />
            </View>
          )}
        </View>
        <View style={hero ? styles.body : [ui.flex, { gap: 5 }]}>
          <Txt
            kind={hero ? 'headlineLgMobile' : 'titleMd'}
            style={{ paddingRight: 32 }}
            numberOfLines={2}
          >
            {title}
          </Txt>
          <Txt kind="bodySm">
            {shortRange(startDate, endDate)} ·{' '}
            {hero ? pluralize(diffDays(startDate, endDate), 'night') + ' · ' + people : status}
          </Txt>
          <View style={ui.row}>
            {hero && <Icon name="location_on" color={c.accent} size={17} />}
            <Txt kind="labelMd" style={ui.flex} numberOfLines={hero ? 3 : 2}>
              {route}
            </Txt>
          </View>
          {hero && (
            <View style={[ui.between, ui.line, { paddingTop: 14, marginTop: 4 }]}>
              <Txt kind="labelMd" style={ui.muted}>
                {pluralize(items.length, 'place')}
                {summary?.savedMin
                  ? ' · ' + formatDuration(summary.savedMin) + ' saved'
                  : summary
                    ? ' · Route planned'
                    : ''}
              </Txt>
              <Icon name="arrow_forward" size={20} />
            </View>
          )}
        </View>
      </Tap>
      {hero && <TripShortcuts plan={plan} />}
      <IconButton
        plain
        name="more_horiz"
        label={'Options for ' + title}
        onPress={options}
        style={[styles.more, hero && { top: 10, right: 12, backgroundColor: c.surfaceTranslucent }]}
      />
    </View>
  );
}

function FirstTrip() {
  return (
    <>
      <View style={ui.card}>
        <View style={{ width: '100%', aspectRatio: 1.58 }}>
          <Image source={cover('')} style={{ width: '100%', height: '100%' }} />
        </View>
        <View style={[styles.body, { padding: 22, gap: 12 }]}>
          <Txt kind="headlineLgMobile">Where to first?</Txt>
          <Txt kind="bodyLg" style={ui.muted}>
            Find places, build a route and plan each day of your trip.
          </Txt>
          <View style={{ marginTop: 6 }}>
            <ActionButton label="New Trip" icon="add" onPress={() => router.push('/trip/new')} />
          </View>
        </View>
      </View>
      <View style={[ui.between, { marginTop: 4 }]}>
        <Txt kind="titleMd">Start with a route</Txt>
        <Tap
          onPress={() => router.navigate({ pathname: '/explore', params: { section: 'routes' } })}
        >
          <Txt kind="labelMd" style={ui.accent}>
            See all
          </Txt>
        </Tap>
      </View>
      <Tap
        style={[ui.card, styles.compact, { marginTop: -8 }]}
        onPress={() => router.push({ pathname: '/trip/new', params: { route: 'pink-city' } })}
      >
        <Image source={cover('Jaipur')} style={styles.thumb} />
        <View style={[ui.flex, { gap: 6 }]}>
          <Txt kind="labelLg">Jaipur &amp; Udaipur</Txt>
          <Txt kind="bodySm">From Delhi · 4 nights</Txt>
        </View>
        <Icon name="chevron_right" color={c.onSurfaceMuted} />
      </Tap>
    </>
  );
}

export default function Trips() {
  const [backup, setBackup] = useState(false);
  const { automatic, pending, working, needsReview } = useCloud();
  const cloudLabel = working
    ? 'Connecting'
    : needsReview
      ? 'Review backup'
      : pending
        ? 'Backup pending'
        : automatic
          ? 'Auto backup'
          : 'Cloud backup';
  const { plans, error, clear, remove, setStatus } = useTripStore();
  const [current, setCurrent] = useState<string>();
  const trip = plans.find((p) => p.trip.id === current)?.trip;
  const close = () => setCurrent(undefined);
  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ui.content}>
        <View style={[ui.between, { marginBottom: 6 }]}>
          <View style={ui.flex}>
            <Txt kind="headlineLg">My Trips</Txt>
            <ConnectionButton />
          </View>
          <Tap onPress={() => setBackup(true)} accessibilityLabel="Cloud backup" style={ui.row}>
            <StatusPill
              label={cloudLabel}
              tone={pending || needsReview ? 'amber' : automatic ? 'sage' : 'stone'}
            />
          </Tap>
        </View>
        {error && (
          <Tap onPress={clear}>
            <Txt style={ui.accent}>{error}</Txt>
          </Tap>
        )}
        {plans.length ? (
          plans.map((plan, i) => (
            <TripCard
              key={plan.trip.id}
              plan={plan}
              hero={!i}
              options={() => setCurrent(plan.trip.id)}
            />
          ))
        ) : (
          <FirstTrip />
        )}
      </ScrollView>
      {!!plans.length && (
        <View style={styles.newTrip}>
          <ActionButton label="New Trip" icon="add" onPress={() => router.push('/trip/new')} />
        </View>
      )}
      {trip && (
        <Sheet title={trip.title} close={close}>
          <Txt kind="labelLg">Trip status</Txt>
          <View style={ui.wrap}>
            {(['draft', 'confirmed', 'active', 'completed'] as const).map((value) => (
              <Tap
                key={value}
                accessibilityState={{ selected: trip.status === value }}
                onPress={() => {
                  void setStatus(trip.id, value);
                  close();
                }}
              >
                <StatusPill
                  label={value[0].toUpperCase() + value.slice(1)}
                  tone={trip.status === value ? 'sage' : 'stone'}
                />
              </Tap>
            ))}
          </View>
          <ActionButton
            label="Edit trip"
            icon="edit"
            onPress={() => {
              close();
              router.push({ pathname: '/trip/new', params: { edit: trip.id } });
            }}
          />
          <ActionButton
            label="Delete trip"
            secondary
            icon="delete"
            onPress={() =>
              Alert.alert(
                'Delete this trip?',
                'This removes tickets, checklists, the itinerary and saved places for “' +
                  trip.title +
                  '”.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                      if (await hasGroup(trip.id).catch(() => true)) {
                        Alert.alert(
                          'Revoke the group links first',
                          'Open Travel → Group to stop sharing before deleting this trip.'
                        );
                        return;
                      }
                      const tickets = plans.find((p) => p.trip.id === trip.id)?.kit?.tickets ?? [];
                      close();
                      if (await remove(trip.id)) {
                        try {
                          discardTickets(tickets);
                        } catch {
                          Alert.alert('Couldn’t remove all ticket files.');
                        }
                      }
                    },
                  },
                ]
              )
            }
          />
        </Sheet>
      )}
      {backup && <BackupSheet close={() => setBackup(false)} />}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 14,
    padding: 14,
  },
  thumb: { width: 78, height: 78, borderRadius: 12 },
  hero: { width: '100%', height: undefined, aspectRatio: 1.88 },
  overlay: { position: 'absolute', top: 16, left: 16, right: 16 },
  body: { padding: 20, gap: 10 },
  more: { position: 'absolute', right: 5, top: 4 },
  newTrip: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, alignItems: 'flex-end' },
});
