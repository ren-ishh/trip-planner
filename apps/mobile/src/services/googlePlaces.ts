import { z } from 'zod';
import { apiGet, buildUrl } from './api';

const https = z.url({ protocol: /^https$/ });
const place = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  address: z.string().nullable(),
  category: z.string().nullable(),
  googleMapsUri: https,
  attributions: z.array(z.object({ provider: z.string(), providerUri: https.nullish() })),
  photo: z.object({
    ref: z.string().min(1),
    mapsUri: https,
    authors: z.array(z.object({ displayName: z.string(), uri: https.nullish() })),
  }).nullable(),
});

export type GooglePlace = z.infer<typeof place>;
const response = z.object({ places: z.array(place).max(20), nextPageToken: z.string().nullable() });
const searchPath = '/google-places/search';

export function searchGooglePlaces(q: string, pageToken?: string, signal?: AbortSignal) {
  return apiGet(searchPath, response, { q, pageToken }, { signal });
}

export function googlePhotoUrl(ref: string) {
  return buildUrl('/google-places/photo', { ref });
}
