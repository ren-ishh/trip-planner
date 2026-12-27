import { Distance } from '@/components/Distance';
import { RouteSketch } from '@/components/RouteSketch';
import { haversineKm } from '@trip/optimizer';
import { router } from 'expo-router';
import { directionsLink, itineraryText } from '@/services/itinerary';
import { Linking, ScrollView, View } from 'react-native';
import { Alert } from '@/services/dialog';
import { shareText } from '@/services/shareText';
import { ActionButton } from '@/components/ActionButton';
import { usePlan } from '@/components/TripContext';
import { Icon, Tap, Txt, ui } from '@/components/Wayfinder';
import { dayStops } from '@/store/plan';
import { colors as c } from '@/theme/tokens';
import { eachDay, formatDayHeader, pluralize } from '@/utils/dateHelpers';

function directions(point: { lat: number; lng: number }) {
  void Linking.openURL(directionsLink(point)).catch(() =>
    Alert.alert('Could not open directions', 'Check your browser or maps app and try again.')
  );
}

export default function RouteOverview() {
  const plan = usePlan();
  const { trip } = plan;
  const cities = [{ name: trip.originName, location: trip.origin }, ...trip.destinations];
  const days = eachDay(trip.startDate, trip.endDate);
  return (
    <ScrollView contentContainerStyle={[ui.content, { paddingTop: 8 }]}>
      <View style={ui.between}>
        <Txt kind="headlineMd" style={ui.flex}>
          Route overview
        </Txt>
        <Tap
          style={ui.row}
          accessibilityLabel="Share itinerary"
          onPress={() =>
            void shareText(itineraryText(plan)).catch(() =>
              Alert.alert('Could not open sharing.')
            )
          }
        >
          <Icon name="share" size={19} color={c.accentText} />
          <Txt kind="labelLg" style={ui.accent}>
            Share
          </Txt>
        </Tap>
      </View>
      <RouteSketch directions={directions} />
      <Txt kind="bodySm">
        Tap a city or stop for directions in Google Maps. City distances are straight-line
        estimates.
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
                  <Distance km={haversineKm(cities[i - 1].location, city.location)} />
                </Txt>
              </View>
            )}
            <Tap
              style={ui.row}
              accessibilityLabel={'Directions to ' + city.name}
              onPress={() => directions(city.location)}
            >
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
              <Icon name="chevron_right" color={c.onSurfaceMuted} size={17} />
            </Tap>
          </View>
        ))}
      </View>
      {!!plan.items.length &&
        !plan.summary &&
        plan.items.map(({ id, place }) => (
          <Tap
            key={id}
            style={[ui.row, ui.line]}
            onPress={() => directions(place.location)}
            disabled={place.source === 'custom' && place.approximate}
          >
            <Icon name="near_me" color={c.accentText} size={18} />
            <Txt style={ui.flex}>{place.name}</Txt>
            <Txt kind="labelSm">
              {place.source === 'custom' && place.approximate ? 'Approximate' : 'Directions'}
            </Txt>
          </Tap>
        ))}
      {!plan.summary && (
        <ActionButton
          label={plan.items.length ? 'Review places' : 'Choose places'}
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
                <Tap
                  key={item.id}
                  accessibilityLabel={'Directions to ' + item.place.name}
                  disabled={item.place.source === 'custom' && item.place.approximate}
                  onPress={() => directions(item.place.location)}
                  style={[ui.row, ui.line, { paddingTop: 12 }]}
                >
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
                      <Distance km={km} /> from{' '}
                      {stops[index - 1]?.city === city ? 'previous stop' : city + ' center'}
                    </Txt>
                  </View>
                  {item.visited && <Icon name="check" color={c.success} />}
                  <Icon name="near_me" size={18} color={c.accentText} />
                </Tap>
              ))}
            </View>
          );
        })}
    </ScrollView>
  );
}
