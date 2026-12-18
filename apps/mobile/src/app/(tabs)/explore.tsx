import { haversineKm } from '@trip/optimizer';
import { router } from 'expo-router';
import { Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { routes } from '@/services/guide';
import { cover } from '@/components/Photo';
import { ActionButton } from '@/components/ActionButton';
import { Txt, Icon, ui } from '@/components/Wayfinder';
import { colors } from '@/theme/tokens';
import { pluralize } from '@/utils/dateHelpers';

export default function Explore() {
  return (
    <SafeAreaView style={ui.page} edges={['top']}>
      <ScrollView contentContainerStyle={[ui.content, { gap: 22 }]}>
        <View style={{ gap: 6 }}>
          <Txt kind="headlineLg">Explore</Txt>
          <Txt style={ui.muted}>Three routes to make your own.</Txt>
        </View>
        {routes.map((r) => {
          const cities = [r.origin, ...r.stops];
          const km = r.stops.reduce(
            (sum, city, i) => sum + haversineKm(cities[i].location, city.location),
            0
          );
          return (
            <View key={r.id} style={ui.card}>
              <View style={{ width: '100%', aspectRatio: 2.15 }}>
                <Image
                  source={cover(r.stops[1].name === 'Alleppey' ? 'Alleppey' : r.stops[0].name)}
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
                  {r.nights} nights · {Math.round(km)} km straight line
                </Txt>
                <Txt kind="bodySm">
                  {r.stops
                    .map((s, i) => s.name + ' · ' + pluralize(r.split[i], 'night'))
                    .join('   /   ')}
                </Txt>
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
    </SafeAreaView>
  );
}
