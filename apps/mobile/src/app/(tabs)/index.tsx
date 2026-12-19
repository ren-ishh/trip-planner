import { useState, useCallback } from 'react';
import { Alert, FlatList, Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { haversineKm } from '@trip/optimizer';

import { useTripStore } from '@/store/tripStore';
import { useConnection } from '@/services/connection';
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
  StatusPill,
  Sheet,
  IconButton,
  ui,
} from '@/components/Wayfinder';
import { ActionButton } from '@/components/ActionButton';
import { colors as c, radius, hairlineCard } from '@/theme/tokens';

type FilterKey = 'all' | 'draft' | 'confirmed' | 'completed';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Drafts' },
  { key: 'confirmed', label: 'Confirmed' },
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
      style={[styles.tile, { borderColor: c.borderSubtle }]}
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

function HeroCard({
  plan,
  onOpenTimeline,
  onEditPlaces,
}: {
  plan: Plan;
  onOpenTimeline: () => void;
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
  const statusLabel = status[0].toUpperCase() + status.slice(1);

  return (
    <View style={styles.heroCard}>
      <Tap
        onPress={onOpenTimeline}
        accessibilityLabel={'Open ' + title}
        style={styles.heroTap}
      >
        <Image source={cover(destinations[0]?.name ?? originName)} style={styles.coverImage} />
        <View style={[styles.heroOverlay, ui.row]}>
          <StatusPill
            label={statusLabel}
            tone={status === 'draft' ? 'stone' : status === 'confirmed' ? 'sage' : 'stone'}
          />
          <View
            style={[
              styles.offlineDot,
              { backgroundColor: c.success },
            ]}
            accessibilityLabel="Saved for offline use"
          />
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
          <View style={[ui.between, { marginTop: 10 }]}>
            <Txt kind="labelSm" style={{ color: c.onSurfaceMuted }}>
              {pluralize(items.length, 'place')}
              {summary?.savedMin
                ? ' · ' + Math.round(summary.savedMin) + ' min saved'
                : summary
                  ? ' · Route planned'
                  : ''}
            </Txt>
            <View style={styles.progressRow}>
              <Txt kind="labelSm" style={{ color: c.onSurfaceMuted }}>
                {visited} of {items.length} visited
              </Txt>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: items.length ? (visited / items.length) * 100 : 0 },
                  ]}
                />
              </View>
            </View>
          </View>
        </View>
      </Tap>
      <View style={[ui.between, { marginTop: 12 }]}>
        <ActionButton label="Open Timeline" icon="arrow_forward" onPress={onOpenTimeline} />
        <ActionButton
          label="Edit Places"
          secondary
          icon="edit"
          onPress={onEditPlaces}
        />
      </View>
    </View>
  );
}

export default function Trips() {
  const { plans, remove, save } = useTripStore();
  const { status: connectionStatus } = useConnection();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [offlineOpen, setOfflineOpen] = useState(false);

  const tripCount = plans.length;
  const draftCount = plans.filter((p) => p.trip.status === 'draft').length;
  const completedCount = plans.filter((p) => p.trip.status === 'completed').length;
  const activeCount = plans.filter((p) => p.trip.status === 'active').length;

  const filtered = plans.filter((p) => {
    const matchFilter = filter === 'all' || p.trip.status === filter;
    const term = search.toLowerCase().trim();
    const matchSearch =
      !term ||
      p.trip.title.toLowerCase().includes(term) ||
      p.trip.originName.toLowerCase().includes(term) ||
      p.trip.destinations.some((d) => d.name.toLowerCase().includes(term));
    return matchFilter && matchSearch;
  });

  const firstPlan = plans[0];
  const showHero = !!firstPlan;
  const online = connectionStatus === 'Online';

  const openTrip = useCallback(
    (id: string) => {
      const plan = plans.find((p) => p.trip.id === id);
      router.push({
        pathname: plan?.summary ? '/trip/[id]/timeline' : '/trip/[id]/places',
        params: { id },
      });
    },
    [plans]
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
      pace: 'balanced',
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
  }, [save]);

  const handleDelete = async (id: string, title: string) => {
    await Alert.alert(
      'Delete this trip?',
      'This removes the itinerary, saved places, tickets and checklist for “' +
        title +
        '”.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await remove(id);
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header Bar */}
        <View style={[ui.between, { marginBottom: 20 }]}>
          <View style={ui.flex}>
            <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
              Wayfinder
            </Txt>
            <Txt kind="headlineLgMobile" style={{ color: c.onCanvas }}>
              My Trips
            </Txt>
          </View>
          <View style={ui.row}>
            <Tap
              onPress={() => setOfflineOpen(true)}
              accessibilityLabel="Offline ready"
              style={[styles.pillTap, { backgroundColor: c.successTint }]}
            >
              <View style={[styles.pillDot, { backgroundColor: c.success }]} />
              <Txt kind="labelSm" style={{ color: c.success }}>
                {online ? 'Online' : 'Offline ready'}
              </Txt>
            </Tap>
            <IconButton
              plain
              name="tune"
              label="Preferences"
              onPress={() => setPreferencesOpen(true)}
              style={styles.prefButton}
            />
          </View>
        </View>

        {/* Quick Search Pill */}
        <UniversalSearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search your trips, stops, or places…"
        />

        {/* 4-Tile Quick Actions Grid */}
        <View style={{ marginTop: 20 }}>
          <Txt kind="titleMd" style={{ color: c.onSurface, marginBottom: 12 }}>
            Quick start
          </Txt>
          <View style={styles.grid}>
            <QuickActionTile
              icon="add"
              title="New Trip"
              subtitle="Multi-stop & Smart Split"
              badgeColor={c.sand}
              onPress={() => router.push('/trip/new')}
            />
            <QuickActionTile
              icon="route"
              title="Route Optimizer"
              subtitle={plans.length ? 'Open active trip' : 'Create a trip first'}
              badgeColor={c.draftTint}
              onPress={() => {
                const active = plans.find((p) => p.trip.status === 'active');
                if (active) openTrip(active.trip.id);
                else router.push('/trip/new');
              }}
            />
            <QuickActionTile
              icon="bookmark"
              title="Ticket Vault"
              subtitle="Offline booking slips"
              badgeColor={c.sand}
              onPress={() => router.push('/vault')}
            />
            <QuickActionTile
              icon="explore"
              title="Explore Routes"
              subtitle="Curated templates"
              badgeColor={c.draftTint}
              onPress={() => router.push('/explore')}
            />
          </View>
        </View>

        {/* Featured / Active Trip Hero Card */}
        {showHero && (
          <HeroCard
            plan={firstPlan}
            onOpenTimeline={() => openTrip(firstPlan.trip.id)}
            onEditPlaces={() => {
              router.push({
                pathname: '/trip/[id]/places',
                params: { id: firstPlan.trip.id },
              });
            }}
          />
        )}

        {/* Filterable "All Trips" List */}
        <View style={{ marginTop: 32 }}>
          <View style={ui.row}>
            <Txt kind="titleMd" style={{ color: c.onSurface, flex: 1 }}>
              All trips {filtered.length > 0 ? '(' + filtered.length + ')' : ''}
            </Txt>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {FILTERS.map((f) => {
                const count =
                  f.key === 'all'
                    ? tripCount
                    : f.key === 'draft'
                      ? draftCount
                      : f.key === 'confirmed'
                        ? activeCount
                        : completedCount;
                return (
                  <Chip
                    key={f.key}
                    label={f.label + (f.key !== 'all' ? ' · ' + count : '')}
                    active={filter === f.key}
                    onPress={() => setFilter(f.key)}
                  />
                );
              })}
            </ScrollView>
          </View>
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.trip.id}
            renderItem={({ item }) => {
              const { trip, items } = item;
              const { id, title, originName, destinations, startDate, endDate, travelers } = trip;
              const people = [
                pluralize(travelers.adults, 'adult'),
                travelers.children && pluralize(travelers.children, 'child', 'children'),
                travelers.seniors && pluralize(travelers.seniors, 'senior'),
              ]
                .filter(Boolean)
                .join(', ');
              const route = [originName, ...destinations.map((d) => d.name)].join(' → ');
              const statusLabel = trip.status[0].toUpperCase() + trip.status.slice(1);
              return (
                <Tap
                  key={id}
                  onPress={() => openTrip(id)}
                  accessibilityLabel={'Open ' + title}
                  style={[styles.listCard, { marginBottom: 12 }]}
                >
                  <View style={styles.listCardRow}>
                    <View style={styles.listCardThumb}>
                      <Image
                        source={cover(destinations[0]?.name ?? originName)}
                        style={styles.listCardThumbImage}
                      />
                    </View>
                    <View style={styles.listCardBody}>
                      <Txt kind="labelLg" numberOfLines={1} style={{ color: c.onSurface }}>
                        {title}
                      </Txt>
                      <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                        {shortRange(startDate, endDate)} · {people}
                      </Txt>
                      <Txt kind="labelMd" numberOfLines={1} style={{ color: c.onSurfaceMuted }}>
                        {route}
                      </Txt>
                    </View>
                    <View style={[ui.row, { gap: 6 }]}>
                      <StatusPill
                        label={statusLabel}
                        tone={
                          trip.status === 'draft'
                            ? 'stone'
                            : trip.status === 'confirmed'
                              ? 'sage'
                              : 'stone'
                        }
                      />
                      <Icon name="chevron_right" color={c.onSurfaceMuted} size={16} />
                    </View>
                  </View>
                  <Tap
                    onPress={(e) => {
                      if (e.preventDefault) e.preventDefault();
                      void handleDelete(id, title);
                    }}
                    accessibilityLabel={'Delete ' + title}
                    style={styles.deleteTap}
                  >
                    <Icon name="delete" color={c.accentText} size={18} />
                  </Tap>
                </Tap>
              );
            }}
            contentContainerStyle={{ paddingBottom: 24 }}
          />
        </View>

        {/* Premium Empty State */}
        {!plans.length && (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <Icon name="luggage" size={36} color={c.accent} />
            </View>
            <Txt kind="headlineLgMobile" style={{ color: c.onCanvas, textAlign: 'center' }}>
              Where to first?
            </Txt>
            <Txt kind="bodyLg" style={[ui.muted, { textAlign: 'center', marginTop: 4 }]}>
              Find places, build a route and plan each day of your trip.
            </Txt>
            <View style={styles.emptyActions}>
              <ActionButton
                label="+ Plan Your First Trip"
                icon="add"
                onPress={() => router.push('/trip/new')}
              />
              <ActionButton
                label="Load Sample Trip (Jaipur & Udaipur)"
                secondary
                icon="route"
                onPress={loadSampleTrip}
              />
            </View>
          </View>
        )}

        {/* Curated Starter Routes Strip */}
        <View style={{ marginTop: 32 }}>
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
                    <Txt kind="labelLg" numberOfLines={1} style={{ color: c.onSurface }}>
                      {r.title}
                    </Txt>
                    <Txt kind="labelMd" numberOfLines={1} style={{ color: c.onSurfaceMuted }}>
                      {citiesList.map((c) => c.name).join(' → ')}
                    </Txt>
                    <Txt kind="bodySm" style={{ color: c.onSurfaceMuted }}>
                      {r.nights} nights · {Math.round(km)} km
                    </Txt>
                  </View>
                </Tap>
              );
            })}
          </ScrollView>
        </View>
      </ScrollView>

      {/* Floating New Trip CTA */}
      {!showHero && (
        <View style={styles.floatingCta}>
          <ActionButton
            label="+ New Trip"
            icon="add"
            onPress={() => router.push('/trip/new')}
          />
        </View>
      )}

      {/* Sheets */}
      {preferencesOpen && (
        <Sheet title="Preferences" close={() => setPreferencesOpen(false)}>
          <Txt kind="titleMd">Default trip pace</Txt>
          <View style={ui.row}>
            {(['relaxed', 'balanced', 'packed'] as const).map((p) => (
              <Tap
                key={p}
                accessibilityState={{ selected: true }}
                style={[ui.flex, styles.paceChip]}
                onPress={() => {}}
              >
                <Txt kind="labelMd">{p[0].toUpperCase() + p.slice(1)}</Txt>
              </Tap>
            ))}
          </View>
          <View style={{ marginTop: 16 }}>
            <Txt kind="titleMd">Distance units</Txt>
            <View style={ui.row}>
              <Chip label="km" active={true} onPress={() => {}} />
              <Chip label="mi" active={false} onPress={() => {}} />
            </View>
          </View>
          <View style={{ marginTop: 24 }}>
            <ActionButton
              label="Load Sample Trip (Jaipur & Udaipur)"
              icon="route"
              onPress={loadSampleTrip}
            />
          </View>
        </Sheet>
      )}
      {offlineOpen && (
        <Sheet title="Offline Ready" close={() => setOfflineOpen(false)}>
          <View style={ui.row}>
            <View style={[styles.stat, { flex: 1 }]}>
              <Txt kind="bodySm" style={ui.muted}>
                Trips on device
              </Txt>
              <Txt kind="labelLg" style={{ color: c.onSurface }}>
                {tripCount}
              </Txt>
            </View>
            <View style={[styles.stat, { flex: 1 }]}>
              <Txt kind="bodySm" style={ui.muted}>
                Connection
              </Txt>
              <Txt kind="labelLg" style={{ color: online ? c.success : c.accentText }}>
                {online ? 'Online' : 'Offline'}
              </Txt>
            </View>
          </View>
          <View style={{ marginTop: 16 }}>
            <Txt kind="titleMd">Offline tips</Txt>
            <View style={styles.tipList}>
              <View style={styles.tip}>
                <View style={[styles.tipDot, { backgroundColor: c.sand }]} />
                <Txt kind="bodyMd">
                  Your trips, places and checklists live in local SQLite — no network needed to open them.
                </Txt>
              </View>
              <View style={styles.tip}>
                <View style={[styles.tipDot, { backgroundColor: c.sand }]} />
                <Txt kind="bodyMd">
                  Search results and place photos are cached for 30 days so they work in airplane mode.
                </Txt>
              </View>
              <View style={styles.tip}>
                <View style={[styles.tipDot, { backgroundColor: c.sand }]} />
                <Txt kind="bodyMd">
                  Changes are marked dirty and sync when you're back online.
                </Txt>
              </View>
            </View>
          </View>
        </Sheet>
      )}
    </SafeAreaView>
  );
}

const styles = {
  tile: {
    flex: 1,
    minWidth: (390 - 40 - 12) / 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 12,
    padding: 16,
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
    flexWrap: 'wrap',
    gap: 12,
  },
  pillTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9999,
  },
  pillDot: {
    height: 6,
    width: 6,
    borderRadius: 3,
  },
  prefButton: {
    width: 44,
    height: 44,
    borderRadius: 9999,
    backgroundColor: c.surface,
    borderColor: c.borderSubtle,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  heroCard: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: 20,
  },
  heroTap: {
    overflow: 'hidden',
  },
  coverImage: {
    width: '100%',
    height: 200,
  },
  heroOverlay: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    justifyContent: 'space-between',
  },
  offlineDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.85)',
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
    flex: 1,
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
  listCard: {
    ...hairlineCard,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  listCardRow: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  listCardThumb: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: c.stoneTrack,
  },
  listCardThumbImage: {
    width: 72,
    height: 72,
  },
  listCardBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  deleteTap: {
    padding: 8,
    opacity: 0.6,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    gap: 12,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: c.alertTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyActions: {
    marginTop: 16,
    gap: 10,
    width: '100%',
  },
  routeCard: {
    width: 170,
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
  floatingCta: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
    alignItems: 'flex-end',
  },
  paceChip: {
    backgroundColor: c.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  stat: {
    gap: 4,
  },
  tipList: {
    gap: 10,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  tipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 4,
  },
} as const;
