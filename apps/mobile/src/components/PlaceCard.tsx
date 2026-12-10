import type { Place } from '@trip/shared';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { photoUrl } from '@/services/api';
import { formatDuration } from '@/utils/dateHelpers';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

export type PlaceCardProps = {
  place: Place;
  added?: boolean;
  onAdd?: (place: Place) => void;
};

function formatCount(count: number): string {
  if (count >= 10_000) return `${Math.round(count / 1000)}k`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

function PlaceCardComponent({ place, added = false, onAdd }: PlaceCardProps) {
  const theme = useTheme();
  const imageUri = photoUrl(place.photoRef, 200);

  const meta = [
    place.category ?? 'Place',
    place.rating !== null ? `★ ${place.rating.toFixed(1)}` : null,
    place.ratingCount !== null ? `(${formatCount(place.ratingCount)})` : null,
    place.source === 'fixture' ? 'sample' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={styles.photo}
          contentFit="cover"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.photo, styles.photoFallback, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText type="subtitle" themeColor="textSecondary">
            {place.name.charAt(0).toUpperCase()}
          </ThemedText>
        </View>
      )}

      <View style={styles.info}>
        <ThemedText type="smallBold" numberOfLines={2}>
          {place.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {meta}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {formatDuration(place.durationMin)} visit
        </ThemedText>
      </View>

      {onAdd ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={added ? `${place.name} added` : `Add ${place.name}`}
          accessibilityState={{ disabled: added }}
          disabled={added}
          hitSlop={8}
          onPress={() => onAdd(place)}
          style={[
            styles.addButton,
            {
              backgroundColor: added ? theme.backgroundSelected : theme.accent,
            },
          ]}>
          <ThemedText
            type="smallBold"
            style={{ color: added ? theme.textSecondary : theme.onAccent }}>
            {added ? 'Added' : 'Add'}
          </ThemedText>
        </Pressable>
      ) : null}
    </ThemedView>
  );
}

export const PlaceCard = memo(PlaceCardComponent);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    borderRadius: Spacing.three,
  },
  photo: {
    width: 64,
    height: 64,
    borderRadius: Spacing.two,
  },
  photoFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: Spacing.half,
  },
  addButton: {
    minHeight: 36,
    minWidth: 64,
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
  },
});
