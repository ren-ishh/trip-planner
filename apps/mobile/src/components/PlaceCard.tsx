import { View } from 'react-native';
import type { Choice } from '@/services/places';
import { colors as c } from '@/theme/tokens';
import { formatDuration } from '@/utils/dateHelpers';
import { Photo } from './Photo';
import { Icon, Tap, Txt, ui } from './Wayfinder';

export function PlaceCard({
  choice,
  added = false,
  preview,
  toggle,
}: {
  choice: Choice;
  added?: boolean;
  preview?: boolean;
  toggle: () => void;
}) {
  const { place, destination } = choice;
  const category =
    place.category
      ?.replace(/^(tourism_sights_|tourism_|entertainment_|catering_)/, '')
      .replaceAll('_', ' ')
      .replace(/^./, (first) => first.toUpperCase()) || 'Place';
  const window = place.openingHours?.[0];
  const hours =
    window &&
    place.openingHours?.length === 7 &&
    place.openingHours.every((p) => p.open === window.open && p.close === window.close)
      ? window.open === window.close
        ? 'Open 24h'
        : window.open + '–' + window.close
      : window
        ? 'Hours vary'
        : 'Hours unknown';
  return (
    <Tap
      accessibilityRole={preview ? 'button' : 'checkbox'}
      accessibilityState={preview ? undefined : { checked: added }}
      accessibilityLabel={
        (preview ? 'View ' : added ? 'Remove ' : 'Add ') + place.name + ', ' + destination.name
      }
      onPress={toggle}
      style={[ui.card, ui.row, { padding: 12, gap: 12 }]}
    >
      <Photo place={place} city={destination.name} />
      <View style={[ui.flex, { gap: 4 }]}>
        <Txt kind="labelLg">{place.name}</Txt>
        <View style={[ui.wrap, { alignItems: 'center', columnGap: 4 }]}>
          {place.rating !== null && (
            <>
              <Icon name="star" size={15} color={c.accent} />
              <Txt kind="labelMd">{place.rating.toFixed(1)}</Txt>
              {place.ratingCount !== null && (
                <Txt kind="labelSm">({place.ratingCount.toLocaleString()})</Txt>
              )}
            </>
          )}
          <Txt kind="labelSm">
            {category} · {destination.name}
          </Txt>
        </View>
        <Txt kind="labelSm">
          {formatDuration(place.durationMin)} · {hours}
        </Txt>
        {place.source === 'guide' && (
          <Txt kind="labelSm" style={ui.accent}>
            Local guide
          </Txt>
        )}
        {place.source === 'fixture' && (
          <Txt kind="labelSm" style={ui.accent}>
            Sample data
          </Txt>
        )}
      </View>
      {preview ? (
        <Icon name="chevron_right" color={c.onSurfaceMuted} />
      ) : (
        <View
          style={{
            padding: 8,
            borderWidth: 1,
            borderRadius: 22,
            borderColor: added ? c.primary : c.timelineLine,
            backgroundColor: added ? c.primary : c.surface,
          }}
        >
          <Icon name={added ? 'check' : 'add'} color={added ? c.onPrimary : c.primary} size={20} />
        </View>
      )}
    </Tap>
  );
}
