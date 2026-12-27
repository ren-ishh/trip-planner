import { LatLng } from '@trip/shared';

// Parse only explicit pins. The @lat,lng pair is usually the camera position.
// This parser is offline-only. Short-link expansion is a separate explicit Worker request.
export function mapsPin(input: string) {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== 'https:' || !/^(www\.|maps\.)?google\.(com|co\.in)$/.test(url.hostname))
      return null;
    if (!url.hostname.startsWith('maps.') && !/^\/maps(\/|$)/.test(url.pathname)) return null;
    const path = decodeURIComponent(url.pathname.replace(/\+/g, ' '));
    const label = path.match(/\/place\/([^/]+)/)?.[1];
    const query = url.searchParams.get('query') ?? url.searchParams.get('q') ?? label ?? '';
    const pair =
      path.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)(?=!|\/|$)/) ??
      query.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!pair) return null;
    const point = LatLng.safeParse({ lat: Number(pair[1]), lng: Number(pair[2]) });
    if (!point.success) return null;
    return {
      ...point.data,
      name: label && !/^[-\d.]+,\s*[-\d.]+$/.test(label) ? label.trim().slice(0, 100) : '',
    };
  } catch {
    return null;
  }
}
