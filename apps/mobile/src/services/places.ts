import { PlacesResponse, type Destination, type Place } from '@trip/shared';
import { useEffect, useMemo, useState } from 'react';
import { haversineKm } from '@trip/optimizer';
import { apiGet, getApiBaseUrl } from './api';
import { cachePlaces, getCachedPlaces } from '@/storage/sqlite';
import type { Stop } from '@/store/plan';

export type Choice = { place: Stop; destination: Destination };
type Source = 'loading' | 'live' | 'cached' | 'offline';
type Result = { places: Place[]; source: Source };
const week = 7 * 24 * 60 * 60 * 1000;
function cacheKey(d: Destination, q: string) {
  return JSON.stringify([getApiBaseUrl(), d.name, d.location.lat, d.location.lng, q.toLowerCase()]);
}

// Show the device cache immediately. A late request for a previous filter
// must never replace the current results, even if cancellation races SQLite.
export function useDiscovery(destinations: Destination[], query: string, city?: string) {
  const [retry, setRetry] = useState(0);
  const q = query.trim().length > 1 ? query.trim() : '';
  const request = useMemo(() => ({ destinations, q, city, retry }), [destinations, q, city, retry]);
  const [snapshot, setSnapshot] = useState<{ request: typeof request; data: Record<string, Result> }>();
  const results = snapshot?.request === request ? snapshot.data : {};
  const visible = destinations.filter((d) => !city || city === d.id);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const { destinations, city, q } = request;
    for (const d of destinations) {
      if (city && d.id !== city) continue;
      const key = cacheKey(d, q);
      function publish(places: Place[], source: Source) {
        if (signal.aborted) return;
        setSnapshot((old) => ({
          request,
          data: { ...(old?.request === request ? old.data : {}), [key]: { places, source } },
        }));
      }
      async function discover() {
        const cached = await getCachedPlaces(key, week).catch(() => null);
        if (signal.aborted) return;
        publish(cached ?? [], cached?.length ? 'cached' : 'loading');
        try {
          const search = q.length >= 2;
          const params = { ...d.location, ...(search ? { q } : { city: d.name }) };
          const response = await apiGet(
            search ? '/places/search' : '/places/top',
            PlacesResponse,
            params,
            { signal }
          );
          if (signal.aborted) return;
          // Guard against providers returning another city's results for a broad search.
          const places = response.places.filter((p) => haversineKm(d.location, p.location) < 100);
          publish(places, response.cached ? 'cached' : 'live');
          // Never replay test fixtures after the server flag has been disabled.
          if (!places.some((p) => p.source === 'fixture')) {
            void cachePlaces(key, places).catch((error) =>
              console.warn('Could not cache places', error)
            );
          }
        } catch {
          publish(cached ?? [], cached?.length ? 'cached' : 'offline');
        }
      }
      void discover();
    }
    return () => controller.abort();
  }, [request]);
  const choices: Choice[] = visible.flatMap((destination) =>
    (results[cacheKey(destination, q)]?.places ?? []).map((place) => ({ destination, place }))
  );
  const states = visible.map((d) => results[cacheKey(d, q)]?.source ?? 'loading');
  return { choices, states, refresh: () => setRetry((n) => n + 1) };
}
