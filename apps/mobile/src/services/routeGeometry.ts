import type { LatLng } from '@trip/shared';
import type { FeatureCollection, LineString } from 'geojson';
import type { RouteMarker } from '../components/GeographicRoute.types';

export function geographicBounds(points: LatLng[]): [number,number,number,number] {
  const lng=points.map(p=>p.lng);
  const lat=points.map(p=>Math.max(-85, Math.min(85,p.lat)));
  const w=Math.min(...lng),e=Math.max(...lng),s=Math.min(...lat),n=Math.max(...lat);
  return [w === e ? w-0.005 : w, s === n ? s-0.005 : s, w === e ? e+0.005 : e, s === n ? n+0.005 : n];
}
export function routeLines(paths: LatLng[][]): FeatureCollection<LineString> {
  return { type:'FeatureCollection',features:paths.filter(p=>p.length>1).map(p=>({type:'Feature',geometry:{type:'LineString',coordinates:p.map(({lat,lng})=>[lng,lat])},properties:{}})) };
}
export function routeBounds(markers: RouteMarker[],paths: LatLng[][]) {
  return geographicBounds([...markers.map(m=>m.location),...paths.flat()]);
}
