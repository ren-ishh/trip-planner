import { haversineKm } from '@trip/optimizer';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { ActionButton } from '@/components/ActionButton';
import { usePlan } from '@/components/TripContext';
import { Icon, Txt, ui } from '@/components/Wayfinder';
import { dayStops } from '@/store/plan';
import { colors as c } from '@/theme/tokens';
import { eachDay, formatDayHeader, pluralize } from '@/utils/dateHelpers';

export default function RouteOverview() {
  const plan = usePlan();
  const { trip } = plan;
  const cities = [{ name: trip.originName, location: trip.origin }, ...trip.destinations];
  const days = eachDay(trip.startDate, trip.endDate);
  return (
    <ScrollView contentContainerStyle={[ui.content, { paddingTop: 8 }]}>
      <Txt kind="headlineMd">Route overview</Txt>
      <Txt kind="bodySm">
        Offline itinerary with straight-line distances between cities and estimated road distances
        for daily stops.
      </Txt>
      <View style={[ui.card, { padding: 18, gap: 8 }]}>
        {cities.map((city, i) => (
          <View key={i} style={{ gap: 8 }}>
            {!!i && (
              <View style={[ui.row, { paddingLeft: 10 }]}>
                <View
                  style={{ width: 1, height: 28, backgroundColor: c.timelineLine, marginRight: 10 }}
                />
                <Txt kind="bodySm">
                  {haversineKm(cities[i - 1].location, city.location).toFixed(1)} km
                </Txt>
              </View>
            )}
            <View style={ui.row}>
              <Icon name={i ? 'location_on' : 'near_me'} color={i ? c.accent : c.primary} />
              <View style={ui.flex}>
                <Txt kind="labelLg">{city.name}</Txt>
                <Txt kind="labelSm">
                  {city.location.lat.toFixed(4)}, {city.location.lng.toFixed(4)}
                </Txt>
              </View>
              <Txt kind="bodySm">
                {i ? pluralize(trip.destinations[i - 1].nights, 'night') : 'Origin'}
              </Txt>
            </View>
          </View>
        ))}
      </View>
      {!plan.summary && (
        <ActionButton
          label="Choose places"
          end="arrow_forward"
          onPress={() =>
            router.navigate({ pathname: '/trip/[id]/places', params: { id: trip.id } })
          }
        />
      )}
      {plan.summary &&
        days.map((date, i) => {
          const stops = dayStops(plan, i);
          if (!stops.length) return null;
          return (
            <View key={date} style={{ gap: 12 }}>
              <Txt kind="titleMd">{formatDayHeader(date, i)}</Txt>
              {stops.map(({ item, city, km }, index) => (
                <View key={item.id} style={[ui.row, ui.line, { paddingTop: 12 }]}>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      backgroundColor: c.sand,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Txt kind="labelMd" style={ui.accent}>
                      {index + 1}
                    </Txt>
                  </View>
                  <View style={ui.flex}>
                    <Txt kind="labelLg">{item.place.name}</Txt>
                    <Txt kind="bodySm">
                      {item.place.source === 'custom' && item.place.approximate
                        ? 'City center estimate'
                        : item.place.location.lat.toFixed(4) +
                          ', ' +
                          item.place.location.lng.toFixed(4)}
                    </Txt>
                    <Txt kind="bodySm">
                      {km.toFixed(1)} km from{' '}
                      {stops[index - 1]?.city === city ? 'previous stop' : city + ' center'}
                    </Txt>
                  </View>
                  {item.visited && <Icon name="check" color={c.success} />}
                </View>
              ))}
            </View>
          );
        })}
    </ScrollView>
  );
}
