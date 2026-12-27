import { LiveTripSummary } from '@/components/LiveTripSummary';
import { TripShortcuts } from '@/components/TripShortcuts';
import { Distance } from '@/components/Distance';
import { savePreferences, usePreferences } from '@/services/preferences';
import { useState, useCallback, useMemo } from 'react';
import { FlatList, Image, ScrollView, View, type ListRenderItem } from 'react-native';
import { Alert } from '@/services/dialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { haversineKm } from '@trip/optimizer';

import { useTripStore } from '@/store/tripStore';
import { BackupSheet } from '@/components/BackupSheet';
import { ConnectionButton } from '@/components/ConnectionButton';
import { type Plan } from '@/store/plan';
import { findCity, routes } from '@/services/guide';
import { addDays, todayStr, diffDays, pluralize, shortRange } from '@/utils/dateHelpers';
import { cover } from '@/components/Photo';
import { UniversalSearchBar } from '@/components/UniversalSearchBar';
import {
  Icon,
  Tap,
  Txt,
  Chip,
  StatusPill, Sheet,
  IconButton,
  ui,
} from '@/components/Wayfinder';
import { ActionButton } from '@/components/ActionButton';
import { colors as c, radius, hairlineCard } from '@/theme/tokens';

type FilterKey = 'all' | Plan['trip']['status'];

const listKey = (plan: Plan) => plan.trip.id;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Drafts' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'active', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
];

function QuickActionTile({
  icon,
  title,
  subtitle,
  badgeColor,
  onPress,
}: {
  icon: 'add' | 'route' | 'bookmark' | 'explore';
  title: string;
  subtitle: string;
  badgeColor: string;
  onPress: () => void;
}) {
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={title}
      style={styles.tile}
    >
      <View style={[styles.iconBadge, { backgroundColor: badgeColor }]}>
        <Icon name={icon} size={20} color={c.accentText} />
      </View>
      <View style={styles.tileBody}>
        <Txt kind="labelLg" style={{ color: c.onSurface }}>
          {title}
        </Txt>
        <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
          {subtitle}
        </Txt>
      </View>
    </Tap>
  );
}

function TripCard({ plan, openTrip, deleteTrip }: {
  plan: Plan;
  openTrip: (id: string) => void;
  deleteTrip: (id: string, title: string) => void;
}) {
  const { id, title, originName, destinations, startDate, endDate, status } = plan.trip;
  return (
    <View style={styles.listCard}>
      <Tap onPress={() => openTrip(id)} accessibilityLabel={'Open ' + title} style={styles.listCardRow}>
        <Image source={cover(destinations[0]?.name ?? originName)} style={styles.listCardThumb} />
        <View style={styles.listCardBody}>
          <Txt kind="labelLg" numberOfLines={2}>{title}</Txt>
          <Txt kind="bodySm">{shortRange(startDate, endDate)}</Txt>
          <Txt kind="labelSm" numberOfLines={1}>{[originName, ...destinations.map((d) => d.name)].join(' → ')}</Txt>
          <StatusPill label={status === 'active' ? 'In progress' : status[0].toUpperCase() + status.slice(1)} tone={status === 'confirmed' || status === 'active' ? 'sage' : 'stone'} />
        </View>
        <Icon name="chevron_right" color={c.onSurfaceMuted} size={16} />
      </Tap>
      <Tap onPress={() => deleteTrip(id, title)} accessibilityLabel={'Delete ' + title} style={styles.deleteTap}>
        <Icon name="delete" color={c.onSurfaceMuted} size={18} />
      </Tap>
    </View>
  );
}

function HeroCard({
  plan,
  onOpenTrip,
  onEditPlaces,
}: {
  plan: Plan;
  onOpenTrip: () => void;
  onEditPlaces: () => void;
}) {
  const { trip, items, summary } = plan;
  const { title, originName, destinations, startDate, endDate, travelers, status } = trip;
  const people = [
    pluralize(travelers.adults, 'adult'),
    travelers.children && pluralize(travelers.children, 'child', 'children'),
    travelers.seniors && pluralize(travelers.seniors, 'senior'),
  ]
    .filter(Boolean)
    .join(', ');
  const route = [originName, ...destinations.map((d) => d.name)].join(' → ');
  const nights = diffDays(startDate, endDate);
  const visited = items.filter((i) => i.visited).length;
  const statusLabel = status === 'active' ? 'In progress' : status[0].toUpperCase() + status.slice(1);

  return (
    <View style={styles.heroCard}>
      <Tap
        onPress={onOpenTrip}
        accessibilityLabel={'Open ' + title}
        style={styles.heroTap}
      >
        <Image source={cover(destinations[0]?.name ?? originName)} style={styles.coverImage} />
        <View style={[styles.heroOverlay, ui.row]}>
          <StatusPill
            label={statusLabel}
            tone={status === 'confirmed' || status === 'active' ? 'sage' : 'stone'}
          />
          <View style={styles.offlineDot}>
            <Icon name="download_done" size={16} color={c.success} />
            <Txt kind="labelSm" style={ui.sage}>Saved</Txt>
          </View>
        </View>
        <View style={styles.heroBody}>
          <Txt kind="titleMd" style={{ color: c.onSurface, marginBottom: 2 }}>
            {title}
          </Txt>
          <Txt kind="bodyMd" style={{ color: c.onSurfaceMuted }}>
            {shortRange(startDate, endDate)} · {pluralize(nights, 'night')} · {people}
          </Txt>
          <View style={[ui.row, { marginTop: 4 }]}>
            <Icon name="location_on" color={c.accent} size={16} />
            <Txt kind="labelMd" style={ui.flex} numberOfLines={1}>
              {route}
            </Txt>
          </View>
          <View style={[ui.between, { marginTop: 10, flexWrap: 'wrap' }]}>
            <Txt kind="labelSm" style={{ color: c.onSurfaceMuted }}>
              {pluralize(items.length, 'place')}
              {summary?.savedMin
                ? ' · ' + Math.round(summary.savedMin) + ' min saved'
                : summary
                  ? ' · Route planned'
                  : ''}
            </Txt>
            {items.length > 0 && <View style={styles.progressRow}>
              <Txt kind="labelSm" style={{ color: c.onSurfaceMuted }}>
                {visited} of {items.length} visited
              </Txt>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: items.length ? (visited / items.length) * 100 + '%' : '0%' },
                  ]}
                />
              </View>
            </View>}
          </View>
        </View>
      </Tap>
      <View style={styles.heroActions}>
        <ActionButton label={summary ? 'Open timeline' : 'Open trip'} icon="arrow_forward" onPress={onOpenTrip} />
        <ActionButton
          label="Edit places"
          secondary
          icon="edit"
          onPress={onEditPlaces}
        />
      </View>
      <View style={{paddingHorizontal:12}}><LiveTripSummary plan={plan} /></View>
      <TripShortcuts plan={plan} />
    </View>
  );
}

export default function Trips() {
  const { plans, remove, save } = useTripStore();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const { pace, unit } = usePreferences();
  const warn = () => Alert.alert('Could not save preferences', 'Try again after checking device storage.');
  const [backupOpen, setBackupOpen] = useState(false);

  const counts = useMemo(() => {
    const next: Record<FilterKey, number> = { all: plans.length, draft: 0, confirmed: 0, active: 0, completed: 0 };
    for (const plan of plans) next[plan.trip.status] += 1;
    return next;
  }, [plans]);
  const term = search.toLowerCase().trim();
  const filtered = useMemo(() => plans.filter(({ trip }) =>
    (filter === 'all' || trip.status === filter) &&
    (!term || [trip.title, trip.originName, ...trip.destinations.map((d) => d.name)]
      .some((value) => value.toLowerCase().includes(term)))
  ), [filter, plans, term]);
  const featured = !term && filter === 'all'
    ? (plans.find((p) => p.trip.status === 'active') ?? plans.find((p) => p.trip.status === 'confirmed') ?? plans[0])
    : undefined;
  const createTrip = () => router.push('/trip/new');

  const openTrip = useCallback(
    (id: string) => {
      router.push({
        pathname: '/trip/[id]/plan',
        params: { id },
      });
    },
    []
  );

  const loadSampleTrip = useCallback(async () => {
    const id = randomUUID();
    const delhi = findCity('Delhi');
    const jaipur = findCity('Jaipur');
    const udaipur = findCity('Udaipur');
    if (!delhi || !jaipur || !udaipur) return;
    const ok = await save({
      id,
      title: 'Jaipur & Udaipur',
      origin: delhi.location,
      originName: 'Delhi',
      startDate: todayStr(),
      endDate: addDays(todayStr(), 4),
      pace,
      travelers: { adults: 2, children: 0, seniors: 0 },
      status: 'draft',
      destinations: [
        { ...jaipur, id: randomUUID(), order: 0, nights: 2 },
        { ...udaipur, id: randomUUID(), order: 1, nights: 2 },
      ],
    });
    if (ok) {
      router.replace({ pathname: '/trip/[id]/places', params: { id } });
    }
  }, [pace, save]);

  const handleDelete = useCallback((id: string, title: string) => {
    Alert.alert('Delete this trip?', 'This removes the itinerary, saved places, tickets and checklist for “' + title + '”.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void remove(id).then((ok) => { if (!ok) Alert.alert('Could not delete trip', useTripStore.getState().error ?? 'Try again.'); }); } },
    ]);
  }, [remove]);

  const renderTrip: ListRenderItem<Plan> = useCallback(({ item }) => (
    <TripCard plan={item} openTrip={openTrip} deleteTrip={handleDelete} />
  ), [handleDelete, openTrip]);

  const header = (
    <View style={styles.sections}>
      <View style={ui.between}>
        <View style={ui.flex}>
          <Txt kind="labelSm" style={styles.kicker}>WAYFINDER</Txt>
          <Txt kind="headlineLg" accessibilityRole="header">My Trips</Txt>
        </View>
        <ConnectionButton compact />
        <IconButton name="tune" label="Preferences" onPress={() => setPreferencesOpen(true)} />
      </View>

      {plans.length ? (
        <UniversalSearchBar value={search} onChangeText={setSearch} placeholder="Search trips or destinations…" />
      ) : (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconWrap}>
            <Icon name="luggage" size={24} color={c.accentText} />
          </View>
          <Txt kind="headlineLgMobile">Where to first?</Txt>
          <Txt kind="bodyMd" style={ui.muted}>Choose where you want to go and your dates. Get a ready-to-follow trip plan.</Txt>
          <ActionButton label="Plan a trip" icon="add" onPress={createTrip} />
        </View>
      )}

      {featured && (
        <View style={{ gap: 10 }}>
          <Txt kind="labelSm" style={styles.kicker}>{featured.trip.status === 'active' ? 'CURRENT TRIP' : featured.trip.status === 'completed' ? 'LAST TRIP' : 'PICK UP WHERE YOU LEFT OFF'}</Txt>
          <HeroCard
            plan={featured}
            onOpenTrip={() => openTrip(featured.trip.id)}
            onEditPlaces={() => router.push({ pathname: '/trip/[id]/places', params: { id: featured.trip.id } })}
          />
        </View>
      )}

      {!term && filter === 'all' && (
        <View style={{ gap: 10 }}>
          <Txt kind="titleMd" accessibilityRole="header">Quick start</Txt>
          <View style={styles.grid}>
            {plans.length ? (
              <QuickActionTile icon="add" title="New trip" subtitle="Plan another route" badgeColor={c.alertTint} onPress={createTrip} />
            ) : (
              <QuickActionTile icon="route" title="Sample trip" subtitle="Jaipur & Udaipur" badgeColor={c.alertTint} onPress={loadSampleTrip} />
            )}
            <QuickActionTile icon="explore" title="Explore" subtitle="Places and routes" badgeColor={c.successTint} onPress={() => router.push('/explore')} />
          </View>
        </View>
      )}

      {!!plans.length && (
        <View style={{ gap: 6 }}>
          <View style={ui.between}>
            <Txt kind="titleMd" accessibilityRole="header">All trips</Txt>
            <Txt kind="labelSm">{pluralize(filtered.length, 'match', 'matches')}</Txt>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
            {FILTERS.map(({ key, label }) => (
              <Chip key={key} label={label + ' · ' + counts[key]} active={filter === key} onPress={() => setFilter(key)} />
            ))}
          </ScrollView>
          {!filtered.length && (
            <Txt kind="bodyMd" style={styles.noResults}>No trips match. Try clearing the search or choosing All.</Txt>
          )}
        </View>
      )}
    </View>
  );

  const footer = !term && filter === 'all' ? (
    <View style={{ gap: 8 }}>
      <View style={ui.between}>
        <Txt kind="titleMd" style={{ color: c.onSurface }}>Starter routes</Txt>
        <Tap
          onPress={() => router.push('/explore')}
          accessibilityLabel="See all routes"
        >
          <Txt kind="labelMd" style={ui.accent}>
            See all
          </Txt>
        </Tap>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 12 }}
      >
        {routes.map((r) => {
          const citiesList = [r.origin, ...r.stops];
          const km = r.stops.reduce(
            (sum, city, i) =>
              sum + haversineKm(citiesList[i].location, city.location),
            0
          );
          return (
            <Tap
              key={r.id}
              onPress={() =>
                router.push({ pathname: '/trip/new', params: { route: r.id } })
              }
              accessibilityLabel={'Use route ' + r.title}
              style={styles.routeCard}
            >
              <View style={styles.routeCardThumb}>
                <Image
                  source={
                    /udaipur|jaipur|rajasthan/i.test(r.title)
                      ? cover('Jaipur')
                      : /mysuru|coorg|coffee/i.test(r.title)
                        ? cover('Mysuru')
                        : cover('Kochi')
                  }
                  style={styles.routeCardThumbImage}
                />
              </View>
              <View style={styles.routeCardBody}>
                <Txt kind="labelLg" numberOfLines={2} style={{ color: c.onSurface }}>
                  {r.title}
                </Txt>
                <Txt kind="labelMd" numberOfLines={2} style={{ color: c.onSurfaceMuted }}>
                  {citiesList.map((c) => c.name).join(' → ')}
                </Txt>
                <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                  {r.nights} nights · <Distance km={km} digits={0} />
                </Txt>
              </View>
            </Tap>
          );
        })}
      </ScrollView>
    </View>
  ) : null;

  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <FlatList
        data={filtered}
        keyExtractor={listKey}
        renderItem={renderTrip}
        ListHeaderComponent={header}
        ListFooterComponent={footer ?? undefined}
        ListFooterComponentStyle={footer ? { marginTop: 12 } : undefined}
        ItemSeparatorComponent={TripSeparator}
        initialNumToRender={5}
        maxToRenderPerBatch={6}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={ui.content}
        showsVerticalScrollIndicator={false}
      />

      {preferencesOpen && (
        <Sheet title="Preferences" close={() => setPreferencesOpen(false)}>
          <Txt kind="titleMd">Default trip pace</Txt>
          <View style={ui.wrap}>
            {(['relaxed', 'balanced', 'packed'] as const).map((p) => (
              <Chip key={p} label={p[0].toUpperCase() + p.slice(1)} active={pace === p}
                onPress={() => void savePreferences({ pace: p }).catch(warn)} />
            ))}
          </View>
          <Txt kind="bodySm">Applies to new trips. Existing itineraries keep their pace.</Txt>
          <Txt kind="titleMd">Distance units</Txt>
          <View style={ui.row}>
            {(['km', 'mi'] as const).map((u) => (
              <Chip key={u} label={u} active={unit === u}
                onPress={() => void savePreferences({ unit: u }).catch(warn)} />
            ))}
          </View>
          <Txt kind="bodySm">Fuel calculations use kilometres and litres.</Txt>
          <ActionButton label="Cloud backup" icon="download_done" onPress={() => {
            setPreferencesOpen(false);
            setBackupOpen(true);
          }} />
          <ActionButton secondary label="Load sample trip · Jaipur & Udaipur" icon="route" onPress={() => {
            setPreferencesOpen(false);
            void loadSampleTrip();
          }} />
        </Sheet>
      )}
      {backupOpen && <BackupSheet close={() => setBackupOpen(false)} />}
    </SafeAreaView>
  );
}

function TripSeparator() {
  return <View style={{ height: 8 }} />;
}

const styles = {
  sections: { gap: 20 },
  kicker: { color: c.accentText, letterSpacing: 1.7 },
  tile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    gap: 8,
    padding: 12,
    borderColor: c.borderSubtle,
    borderWidth: 1,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBody: {
    flex: 1,
    minWidth: 0,
  },
  grid: {
    flexDirection: 'row',
    gap: 10,
  },
  heroCard: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
  heroTap: {
    overflow: 'hidden',
  },
  coverImage: {
    width: '100%',
    height: 168,
  },
  heroOverlay: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    justifyContent: 'space-between',
  },
  offlineDot: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    gap: 4,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surfaceTranslucent,
  },
  heroBody: {
    padding: 20,
    gap: 8,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressTrack: {
    width: 36,
    height: 6,
    backgroundColor: c.stoneTrack,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    backgroundColor: c.success,
    borderRadius: 3,
  },
  listCard: { ...hairlineCard, flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  listCardRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  listCardThumb: { width: 56, height: 64, borderRadius: radius.md, backgroundColor: c.stoneTrack },
  listCardBody: { flex: 1, minWidth: 0, gap: 4, alignItems: 'flex-start' },
  deleteTap: { alignItems: 'center', borderLeftWidth: 1, borderColor: c.borderSubtle },
  noResults: { padding: 12, color: c.onSurfaceMuted, backgroundColor: c.sand, borderRadius: radius.md },
  emptyCard: { backgroundColor: c.sand, borderRadius: radius.xl, padding: 18, gap: 10, alignItems: 'flex-start' },
  emptyIconWrap: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeCard: {
    width: 170,
    justifyContent: 'flex-start',
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: c.surface,
  },
  routeCardThumb: {
    width: 170,
    height: 100,
    overflow: 'hidden',
    backgroundColor: c.stoneTrack,
  },
  routeCardThumbImage: {
    width: 170,
    height: 100,
  },
  routeCardBody: {
    padding: 12,
    gap: 4,
  },
} as const;
