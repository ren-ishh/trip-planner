import * as Shared from '@trip/shared';

import { ApiRequestError, apiGet, isAbortError, type ApiParams } from '@/services/api';
import { cachePlaces, getCachedPlaces } from '@/storage/sqlite';

/**
 * Places are read through the API proxy (no Google keys in the app). Results
 * are cached locally so a dead connection doesn't leave the user with a blank
 * screen. Cache TTL is deliberately short; check Google's caching terms before
 * extending it.
 */
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function nearKey(near?: Shared.LatLng): string {
  if (!near) return 'any';
  return `${near.lat.toFixed(2)},${near.lng.toFixed(2)}`;
}

export async function searchPlaces(
  query: string,
  near?: Shared.LatLng,
  signal?: AbortSignal
): Promise<Shared.PlacesResponse> {
  const q = query.trim();
  if (q.length < 2) {
    throw new ApiRequestError('invalid_query', 'Type at least 2 characters to search.');
  }

  const params: ApiParams = { q, lat: near?.lat, lng: near?.lng };
  return fetchPlaces('/places/search', params, `search:${q.toLowerCase()}:${nearKey(near)}`, signal);
}

export async function topPlaces(
  city: string,
  near?: Shared.LatLng,
  signal?: AbortSignal
): Promise<Shared.PlacesResponse> {
  const trimmed = city.trim();
  if (!trimmed) {
    throw new ApiRequestError('invalid_query', 'Pick a destination first.');
  }

  const params: ApiParams = { city: trimmed, lat: near?.lat, lng: near?.lng };
  return fetchPlaces('/places/top', params, `top:${trimmed.toLowerCase()}:${nearKey(near)}`, signal);
}

async function fetchPlaces(
  path: string,
  params: ApiParams,
  cacheKey: string,
  signal?: AbortSignal
): Promise<Shared.PlacesResponse> {
  try {
    const response = await apiGet(path, Shared.PlacesResponse, params, { signal });
    if (response.places.length > 0) {
      await cachePlaces(cacheKey, response.places).catch((error: unknown) => {
        console.warn('[places] Could not write cache.', error);
      });
    }
    return response;
  } catch (error) {
    if (isAbortError(error)) throw error;

    const cached = await getCachedPlaces(cacheKey, CACHE_TTL_MS).catch(() => null);
    if (cached && cached.length > 0) {
      return { places: cached, cached: true };
    }
    throw error;
  }
}
