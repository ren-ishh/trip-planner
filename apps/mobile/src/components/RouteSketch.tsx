import { useState } from 'react';
import GeographicRoute from './GeographicRoute';
import { useConnection } from '@/services/connection';
import { Pressable, ScrollView, View } from 'react-native';
import type { LatLng } from '@trip/shared';
import { segmentsFor } from '@/services/journey';
import { colors as c } from '@/theme/tokens';
import { dayStops } from '@/store/plan';
import { eachDay } from '@/utils/dateHelpers';
import { MapCredits } from './DiscoveryStatus';
import { usePlan } from './TripContext';
import { Chip, Icon, Tap, Txt, ui } from './Wayfinder';

type Marker = { name: string; location: LatLng; color?: string };
const dayColors = [c.accentText,c.success,c.primary,c.onSurfaceMuted];
const height = 214;
const inset = 28;
function project(points: LatLng[], width: number) {
  const lat = points.map((p) => p.lat);
  const lng = points.map((p) => p.lng);
  const center = {
    lat: (Math.max(...lat) + Math.min(...lat)) / 2,
    lng: (Math.max(...lng) + Math.min(...lng)) / 2,
  };
  const correction = Math.cos((center.lat * Math.PI) / 180);
  const scale = Math.min(
    (width - 2 * inset) / Math.max(0.00001, (Math.max(...lng) - Math.min(...lng)) * correction),
    (height - 2 * inset) / Math.max(0.00001, Math.max(...lat) - Math.min(...lat))
  );
  return (p: LatLng) => ({
    x: width / 2 + (p.lng - center.lng) * scale * correction,
    y: height / 2 - (p.lat - center.lat) * scale,
  });
}

export function RouteSketch({ directions, selectedDay, onDay }: { directions: (point: LatLng) => void; selectedDay?: number; onDay?: (day: number) => void }) {
  const plan = usePlan();
  const { trip, kit } = plan;
  const [width, resize] = useState(320);
  const [localDay, choose] = useState(-1);
  const day = selectedDay ?? localDay;
  const connection = useConnection(s => s.status);
  const [geographic, setGeographic] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const showGeo = geographic && !unavailable && connection === 'Online';
  const [selected, select] = useState(0);
  const schedule = eachDay(trip.startDate, trip.endDate).map((_, index) =>
    dayStops(plan, index)
      .filter((stop) => stop.item.place.source !== 'google' && stop.item.place.source !== 'fixture' && !(stop.item.place.source === 'custom' && stop.item.place.approximate))
      .map((stop) => ({ ...stop.item.place, color: dayColors[index % dayColors.length] }))
  );
  const cities = [{ name: trip.originName, location: trip.origin }, ...trip.destinations];
  const local = !!schedule[day]?.length;
  const markers: Marker[] = local ? schedule[day] : cities;
  const active = selected < markers.length ? selected : 0;
  const routes = local
    ? [markers.map((p) => p.location)]
    : segmentsFor(trip).map((segment) => {
        const leg = kit?.legs[segment.id];
        if (leg?.mode === 'own_vehicle' && leg.road) return leg.road.points;
        return [segment.from.location, segment.to.location];
      });
  const road = !local && routes.some((points) => points.length > 2);
  const xy = project([...routes.flat(), ...markers.map((p) => p.location)], width);
  function change(value: number) {
    choose(value);
    onDay?.(value);
    select(0);
  }
  return (
    <View style={{ gap: 10 }}>
      {schedule.some((s) => s.length > 0) && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
        >
          <Chip active={!local} label="Whole trip" onPress={() => change(-1)} />
          {schedule.map(
            (s, i) =>
              s.length > 0 && (
                <Chip
                  key={i}
                  active={day === i}
                  label={'Day ' + (i + 1)}
                  onPress={() => change(i)}
                />
              )
          )}
        </ScrollView>
      )}
      <View style={[ui.card]}>
        {showGeo ? <GeographicRoute
          key={day + ':' + JSON.stringify([markers,routes])}
          markers={markers} paths={routes} active={active} select={select} height={height}
          failure={() => setUnavailable(true)} /> : <View
          style={{ height, backgroundColor: c.sand, overflow: 'hidden' }}
          onLayout={(e) => resize(e.nativeEvent.layout.width)}
        >
          {[1, 2, 3, 4, 5].map((i) => (
            <View
              key={'v' + i}
              style={{
                position: 'absolute',
                height,
                width: 1,
                backgroundColor: c.borderSubtle,
                left: (width * i) / 6,
              }}
            />
          ))}
          {[1, 2, 3].map((i) => (
            <View
              key={'h' + i}
              style={{
                position: 'absolute',
                width,
                height: 1,
                backgroundColor: c.borderSubtle,
                top: (height * i) / 4,
              }}
            />
          ))}
          <View style={{ position: 'absolute', top: 10, right: 14, alignItems: 'center' }}>
            <Icon name="arrow_upward" size={16} color={c.onSurfaceMuted} />
            <Txt kind="labelSm">N</Txt>
          </View>
          {routes.map((points, section) => {
            const stride = Math.max(1, Math.ceil(points.length / 48));
            const vertices = points
              .filter((p, i) => i % stride === 0 || i === points.length - 1)
              .map(xy);
            return vertices.slice(1).map((v, i) => {
              const u = vertices[i],
                dx = v.x - u.x,
                dy = v.y - u.y;
              const length = Math.hypot(dx, dy);
              return (
                <View
                  key={section + '-' + i}
                  style={{
                    position: 'absolute',
                    top: (u.y + v.y) / 2 - 1.5,
                    left: (u.x + v.x - length) / 2,
                    width: length + 1,
                    height: 3,
                    borderRadius: 2,
                    backgroundColor: c.accent,
                    transform: [{ rotate: Math.atan2(dy, dx) + 'rad' }],
                  }}
                />
              );
            });
          })}
          {markers.map((m, i) => {
            const { x, y } = xy(m.location);
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={m.name}
                hitSlop={6}
                onPress={() => select(i)}
                style={{
                  position: 'absolute',
                  left: x - 16,
                  top: y - 16,
                  zIndex: i === active ? 2 : 1,
                  borderWidth: 2,
                  borderColor: c.surface,
                  borderRadius: 16,
                  height: 32,
                  width: 32,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: i === active ? c.primary : m.color ?? c.accentText,
                }}
              >
                <Txt kind="labelMd" style={{ color: c.surface }}>
                  {i + 1}
                </Txt>
              </Pressable>
            );
          })}
        </View>}
        <View style={[ui.row, { paddingHorizontal: 10, paddingVertical: 6 }]}>
          <Tap
            style={{ alignItems: 'center' }}
            accessibilityLabel="Previous marker"
            onPress={() => select((active + markers.length - 1) % markers.length)}
          >
            <Icon name="chevron_left" />
          </Tap>
          <Tap style={[ui.row, ui.flex]} onPress={() => directions(markers[active].location)}>
            <Txt kind="labelLg" style={ui.flex} numberOfLines={2}>
              {active + 1}. {markers[active].name}
            </Txt>
            <Icon name="near_me" size={18} color={c.accentText} />
          </Tap>
          <Tap
            style={{ alignItems: 'center' }}
            accessibilityLabel="Next marker"
            onPress={() => select((active + 1) % markers.length)}
          >
            <Icon name="chevron_right" />
          </Tap>
        </View>
      </View>
      <View style={ui.between}>
        <Txt kind="labelSm" style={ui.flex}>{showGeo ? 'Geographic map · route estimates' : 'Offline route sketch'}</Txt>
        <Tap onPress={()=>{setGeographic(!showGeo);setUnavailable(false);}} accessibilityLabel={showGeo?'Use offline sketch':'Try geographic map'}>
          <Txt kind="labelMd" style={ui.accent}>{showGeo?'Offline sketch':'Try map'}</Txt>
        </Tap>
      </View>
      <Txt kind="labelSm">
        {road
          ? 'Saved road shapes and straight-line connections.'
          : 'Straight lines between stops (not turn-by-turn navigation).'}{' '}
        Tap a number to select it.
      </Txt>
      {(road || local) && <MapCredits />}
      {showGeo && <Txt kind="labelSm" style={ui.muted}>OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors</Txt>}
    </View>
  );
}
