import { Linking, View } from 'react-native';
import { Alert } from '@/services/dialog';
import type { useDiscovery } from '@/services/places';
import { colors } from '@/theme/tokens';
import { IconButton, Txt, ui } from './Wayfinder';

function credit(url: string) {
  void Linking.openURL(url).catch(() => Alert.alert('Could not open link', url));
}

export function MapCredits() {
  return (
    <View style={ui.wrap}>
      <Txt
        kind="labelSm"
        accessibilityRole="link"
        style={ui.accent}
        onPress={() => credit('https://www.geoapify.com/')}
      >
        Powered by Geoapify
      </Txt>
      <Txt
        kind="labelSm"
        accessibilityRole="link"
        style={ui.accent}
        onPress={() => credit('https://www.openstreetmap.org/copyright')}
      >
        © OpenStreetMap contributors
      </Txt>
    </View>
  );
}

type Props = {
  discovery: ReturnType<typeof useDiscovery>;
  waiting: boolean;
  osm: boolean;
};

export function DiscoveryStatus({ discovery, waiting, osm }: Props) {
  const { states, problem, choices, refresh } = discovery;
  const loading = waiting || states.includes('loading') || states.includes('refreshing');
  const saved = states.includes('cached');
  const message = loading
    ? 'Finding places…'
    : problem
      ? problem + (saved ? ' Showing saved results.' : '')
      : choices.some(({ place }) => place.source === 'fixture')
        ? 'Sample results'
        : !choices.length
          ? 'No online matches nearby'
          : states.includes('serverCache')
            ? 'Online · Recently saved by the server'
            : 'Online · Live results';
  return (
    <View style={{ gap: 6 }}>
      <View style={ui.between}>
        <Txt
          kind="labelMd"
          accessibilityLiveRegion="polite"
          style={[ui.flex, loading ? ui.muted : problem ? ui.accent : ui.sage]}
        >
          {message}
        </Txt>
        {!loading && problem && (
          <View style={{ backgroundColor: colors.sand, borderRadius: 24 }}>
            <IconButton name="refresh" label="Retry live search" plain onPress={refresh} />
          </View>
        )}
      </View>
      {osm && <MapCredits />}
    </View>
  );
}
