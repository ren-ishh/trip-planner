import type { ItineraryItem, LatLng } from '@trip/shared';
import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDayHeader, formatDuration } from '@/utils/dateHelpers';
import { travelMinutes } from '@/utils/haversine';

import { ThemedText } from './themed-text';

export type TimelineDaySectionProps = {
  dayIndex: number;
  date: string;
  title?: string;
  items: ItineraryItem[];
  anchor: LatLng;
  avgSpeedKmh?: number;
  onToggleVisited: (itemId: string) => void;
  onRemove: (itemId: string) => void;
};

export function TimelineDaySection({
  dayIndex,
  date,
  title,
  items,
  anchor,
  avgSpeedKmh = 30,
  onToggleVisited,
  onRemove,
}: TimelineDaySectionProps) {
  const theme = useTheme();
  const ordered = [...items].sort((a, b) => a.position - b.position);

  let travelTotal = 0;
  let previous = anchor;
  for (const item of ordered) {
    travelTotal += travelMinutes(previous, item.place.location, avgSpeedKmh);
    previous = item.place.location;
  }
  const visitTotal = ordered.reduce((sum, item) => sum + item.place.durationMin, 0);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <ThemedText type="smallBold">{title ?? formatDayHeader(date, dayIndex)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {ordered.length === 0
              ? 'Nothing planned'
              : `${ordered.length} ${ordered.length === 1 ? 'place' : 'places'} · ${formatDuration(visitTotal)} visiting · ${formatDuration(travelTotal)} travel`}
          </ThemedText>
        </View>
      </View>

      {ordered.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
          Add places, then optimize to fill this day.
        </ThemedText>
      ) : (
        <View style={styles.items}>
          {ordered.map((item, index) => {
            const legTravel =
              index === 0
                ? travelMinutes(anchor, item.place.location, avgSpeedKmh)
                : travelMinutes(ordered[index - 1].place.location, item.place.location, avgSpeedKmh);

            return (
              <View key={item.id}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.leg}>
                  ↓ {formatDuration(legTravel)} travel
                </ThemedText>
                <View style={styles.itemRow}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: item.visited }}
                    accessibilityLabel={`Mark ${item.place.name} as visited`}
                    hitSlop={6}
                    onPress={() => onToggleVisited(item.id)}
                    style={[
                      styles.checkbox,
                      {
                        borderColor: item.visited ? theme.accent : theme.textSecondary,
                        backgroundColor: item.visited ? theme.accent : 'transparent',
                      },
                    ]}>
                    {item.visited ? (
                      <ThemedText type="smallBold" style={{ color: theme.onAccent }}>
                        ✓
                      </ThemedText>
                    ) : null}
                  </Pressable>

                  <View style={styles.itemText}>
                    <ThemedText
                      type="smallBold"
                      numberOfLines={2}
                      style={item.visited ? styles.visitedText : undefined}>
                      {item.place.name}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatDuration(item.place.durationMin)} · {item.place.category ?? 'Place'}
                    </ThemedText>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.place.name}`}
                    hitSlop={8}
                    onPress={() => onRemove(item.id)}>
                    <ThemedText type="small" themeColor="textSecondary">
                      ✕
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerText: {
    flex: 1,
    gap: Spacing.half,
  },
  empty: {
    paddingVertical: Spacing.two,
  },
  items: {
    gap: Spacing.one,
  },
  leg: {
    paddingVertical: Spacing.half,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: {
    flex: 1,
    gap: Spacing.half,
  },
  visitedText: {
    textDecorationLine: 'line-through',
    opacity: 0.5,
  },
});
