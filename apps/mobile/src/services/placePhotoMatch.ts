import type { GooglePlace } from './googlePlaces';
const normalize = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Exact names and destination context are required; never display another place's photo. */
export function matchGooglePhoto(results: GooglePlace[], name: string, city: string) {
  const target = normalize(name);
  const area = normalize(city);
  const matches = results.filter((r) => r.photo && normalize(r.name) === target &&
    r.address && area && normalize(r.address).includes(area));
  return matches.length === 1 ? matches[0] : undefined;
}

