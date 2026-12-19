import { PlacesResponse, type Destination, type Place } from '@trip/shared';
import { AppState } from 'react-native';
import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { refreshConnection, useConnection } from './connection';
import { haversineKm } from '@trip/optimizer';
import { apiGet, getApiBaseUrl, ApiRequestError } from './api';
import { cachePlaces, getCachedPlaces } from '@/storage/sqlite';
import type { Stop } from '@/store/plan';

export type Choice = { place: Stop; destination: Destination };
type Source = 'refreshing' | 'loading' | 'live' | 'serverCache' | 'cached' | 'unavailable';
type Result = { places: Place[]; source: Source; problem?: string };
const week = 7 * 24 * 60 * 60 * 1000;
type Category = 'meal' | 'nature';
function cacheKey(d: Destination, q: string, kind?: Category) {
  return JSON.stringify([
    getApiBaseUrl(),
    d.name,
    d.location.lat,
    d.location.lng,
    q.toLowerCase(),
    ...(kind ? [kind] : []),
  ]);
}

// Show the device cache immediately. A late request for a previous filter
// must never replace the current results, even if cancellation races SQLite.
export function useDiscovery(
  destinations: Destination[],
  query: string,
  city?: string,
  category?: Category
) {
  const [retry, setRetry] = useState(0);
  const q = query.trim().length > 1 ? query.trim() : '';
  const kind = q ? undefined : category;
  const recovery = useConnection((s) => s.recovery);
  const request = useMemo(
    () => ({ destinations, q, city, retry, recovery, kind }),
    [destinations, q, city, retry, recovery, kind]
  );
  const [snapshot, setSnapshot] = useState<{
    request: typeof request;
    data: Record<string, Result>;
  }>();
  const results = snapshot?.request === request ? snapshot.data : {};
  const visible = destinations.filter((d) => !city || city === d.id);
  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      const signal = controller.signal;
      const { destinations, city, q, kind } = request;
      for (const d of destinations) {
        if (city && d.id !== city) continue;
        const key = cacheKey(d, q, kind);
        function publish(places: Place[], source: Source, problem?: string) {
          if (signal.aborted) return;
          setSnapshot((old) => ({
            request,
            data: {
              ...(old?.request === request ? old.data : {}),
              [key]: { places, source, problem },
            },
          }));
        }
        async function discover() {
          const cached = await getCachedPlaces(key, week).catch(() => null);
          if (signal.aborted) return;
          publish(cached ?? [], cached?.length ? 'refreshing' : 'loading');
          try {
            const search = q.length >= 2;
            const params = { ...d.location, ...(search ? { q } : { city: d.name, kind }) };
            // Spread requests for multi-city routes to respect the free provider quota.
            const slot = city ? 0 : destinations.indexOf(d);
            if (slot) await new Promise((resolve) => setTimeout(resolve, slot * 240));
            if (signal.aborted) return;
            const response = await apiGet(
              search ? '/places/search' : '/places/top',
              PlacesResponse,
              params,
              { signal }
            );
            if (signal.aborted) return;
            // Guard against providers returning another city's results for a broad search.
            const places = response.places.filter((p) => haversineKm(d.location, p.location) < 100);
            publish(places, response.cached ? 'serverCache' : 'live');
            // Never replay test fixtures after the server flag has been disabled.
            if (!places.some((p) => p.source === 'fixture')) {
              void cachePlaces(key, places).catch((error) =>
                console.warn('Could not cache places', error)
              );
            }
          } catch (error) {
            if (signal.aborted) return;
            const failure = error instanceof ApiRequestError ? error : undefined;
            const network = failure?.code === 'network_error' || failure?.code === 'timeout';
            if (network) void refreshConnection();
            const message =
              failure?.status === 429
                ? 'Search limit reached. Try again in a minute.'
                : failure?.code === 'timeout'
                  ? 'Search timed out.'
                  : network
                    ? 'Can’t reach the server.'
                    : 'Place search is temporarily unavailable.';
            publish(
              cached ?? [],
              cached?.length ? 'cached' : 'unavailable',
              d.name + ' · ' + message
            );
          }
        }
        void discover();
      }
      return () => controller.abort();
    }, [request])
  );
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') setRetry((n) => n + 1);
      });
      return () => sub.remove();
    }, [])
  );
  const choices: Choice[] = visible.flatMap((destination) =>
    (results[cacheKey(destination, q, kind)]?.places ?? []).map((place) => ({ destination, place }))
  );
  const states = visible.map((d) => results[cacheKey(d, q, kind)]?.source ?? 'loading');
  const problem = visible
    .map((d) => results[cacheKey(d, q, kind)]?.problem)
    .filter(Boolean)
    .join(' ');
  function refresh() {
    if (useConnection.getState().status !== 'Online') void refreshConnection();
    setRetry((n) => n + 1);
  }
  return { choices, states, problem, refresh };
}
