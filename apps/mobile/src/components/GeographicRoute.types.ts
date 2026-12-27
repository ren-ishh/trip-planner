import type { LatLng } from '@trip/shared';
export type RouteMarker = { name: string; location: LatLng; color?: string };
export type GeographicRouteProps = {
  markers: RouteMarker[];
  paths: LatLng[][];
  active: number;
  select: (index: number) => void;
  failure: () => void;
  height: number;
};
