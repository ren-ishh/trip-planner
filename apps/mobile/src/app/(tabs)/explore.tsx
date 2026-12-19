import { Distance } from '@/components/Distance';
import { GooglePlaceDiscovery } from '@/components/GooglePlaceDiscovery';
import { CityDiscovery } from '@/components/CityDiscovery';
import { haversineKm } from '@trip/optimizer';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { routes } from '@/services/guide';
import { cover } from '@/components/Photo';
import { ActionButton } from '@/components/ActionButton';
import { Chip, Txt, Icon, ui } from '@/components/Wayfinder';
import { colors } from '@/theme/tokens';
import { pluralize } from '@/utils/dateHelpers';

export default function Explore() {
  const { city, section } = useLocalSearchParams<{ city?: string; section?: string }>();
  const places = section !== 'routes' && section !== 'live';
  const subtitle = places
    ? 'Browse a city and save stops to a trip.'
    : section === 'live' ? 'Find places and real photos from Google Maps.' : 'Start with a route, then make it your own.';
  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <View style={[ui.content, { paddingBottom: 8, gap: 10 }]}>
        <View>
          <Txt kind="labelSm" style={{ color: colors.accentText, letterSpacing: 1.7 }}>DISCOVER</Txt>
          <Txt kind="headlineLg" accessibilityRole="header">Explore</Txt>
          <Txt kind="bodySm">{subtitle}</Txt>
        </View>
        <View style={[ui.wrap, { rowGap: 6 }]}>
          <Chip
            label="Places"
            active={places}
            onPress={() => router.setParams({ section: 'places' })}
          />
          <Chip
            label="Live search"
            active={section === 'live'}
            onPress={() => router.setParams({ section: 'live' })}
          />
          <Chip
            label="Routes"
            active={section === 'routes'}
            onPress={() => router.setParams({ section: 'routes' })}
          />
        </View>
      </View>
      {places ? (
        <CityDiscovery key={city} initialCity={city} />
      ) : section === 'live' ? (
        <GooglePlaceDiscovery key={city} initialCity={city} />
      ) : (
        <ScrollView contentContainerStyle={[ui.content, { gap: 22 }]}>
          {routes.map((r) => {
            const cities = [r.origin, ...r.stops];
            const km = r.stops.reduce(
              (sum, city, i) => sum + haversineKm(cities[i].location, city.location),
              0
            );
            return (
              <View key={r.id} style={ui.card}>
                <View style={{ width: '100%', aspectRatio: 2.35, maxHeight: 220 }}>
                  <Image
                    source={cover(r.stops[1]?.name === 'Alleppey' ? 'Alleppey' : r.stops[0]?.name ?? r.origin.name)}
                    style={{ width: '100%', height: '100%' }}
                  />
                </View>
                <View style={{ padding: 18, gap: 10 }}>
                  <Txt kind="headlineMd">{r.title}</Txt>
                  <View style={ui.row}>
                    <Icon name="location_on" color={colors.accent} size={18} />
                    <Txt kind="labelMd" style={ui.flex}>
                      {cities.map((city) => city.name).join(' → ')}
                    </Txt>
                  </View>
                  <Txt kind="bodySm">
                    {r.nights} nights · <Distance km={km} digits={0} /> straight line
                  </Txt>
                  <View style={[ui.wrap, { rowGap: 6 }]}>
                    {r.stops.map((stop, index) => (
                      <Txt key={stop.name + index} kind="labelSm" style={{ backgroundColor: colors.sand, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                        {stop.name} · {pluralize(r.split[index], 'night')}
                      </Txt>
                    ))}
                  </View>
                  <ActionButton
                    secondary
                    label="Use this route"
                    end="arrow_forward"
                    onPress={() => router.push({ pathname: '/trip/new', params: { route: r.id } })}
                  />
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
