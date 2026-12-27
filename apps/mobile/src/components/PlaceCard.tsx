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
  onPreview,
  busy = false,
}: {
  choice: Choice;
  added?: boolean;
  preview?: boolean;
  toggle: () => void;
  onPreview?: () => void;
  busy?: boolean;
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
  const details = (
    <>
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
    </>
  );
  if (preview) {
    return (
      <Tap accessibilityRole="button" accessibilityLabel={'View ' + place.name + ', ' + destination.name}
        onPress={toggle} style={[ui.card, ui.row, { padding: 12, gap: 12 }]}>
        {details}
        <Icon name="chevron_right" color={c.onSurfaceMuted} />
      </Tap>
    );
  }
  return (
    <View style={[ui.card, ui.row, { padding: 12, gap: 10 }]}>
      <Tap onPress={onPreview ?? toggle} accessibilityLabel={'View ' + place.name + ', ' + destination.name}
        style={[ui.row, ui.flex, { gap: 10 }]}>
        {details}
      </Tap>
      <Tap onPress={toggle} disabled={busy} accessibilityRole="checkbox"
        accessibilityState={{ checked: added }}
        accessibilityLabel={(added ? 'Remove ' : 'Add ') + place.name + ', ' + destination.name}
        style={{ minWidth: 58, alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 6,
          borderRadius: 18, borderWidth: 1, borderColor: added ? c.primary : c.timelineLine,
          backgroundColor: added ? c.primary : c.surface }}>
        <Icon name={added ? 'check' : 'add'} color={added ? c.onPrimary : c.primary} size={20} />
        <Txt kind="labelSm" style={{ color: added ? c.onPrimary : c.primary }}>{added ? 'Added' : 'Add'}</Txt>
      </Tap>
    </View>
  );
}
