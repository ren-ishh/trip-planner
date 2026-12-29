import { ApiError } from '@trip/shared'
import { Hono } from 'hono'
import { z } from 'zod'

const api = 'https://places.googleapis.com/v1'
const mask = [
  'nextPageToken', 'places.id', 'places.displayName', 'places.formattedAddress',
  'places.primaryTypeDisplayName', 'places.googleMapsUri', 'places.attributions', 'places.photos',
].join(',')
const text = z.string().trim().min(1)
const photoRef = z.string().regex(/^places\/[\w-]{1,300}\/photos\/[\w-]{1,2000}$/)
const placeId = z.string().regex(/^[\w-]{1,300}$/)
const pageToken = z.string().min(1).max(2500).regex(/^[!-~]+$/)

const isGoogleMapsLink = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password &&
      (url.hostname === 'maps.google.com' || url.hostname === 'maps.app.goo.gl' ||
       (url.hostname === 'www.google.com' && /^\/maps(?:\/|$)/.test(url.pathname)))
  } catch { return false }
}
const mapsLink = z.string().refine(isGoogleMapsLink)
const httpsLink = z.url({ protocol: /^https$/ })
const upstreamPhoto = z.object({
  name: photoRef,
  googleMapsUri: mapsLink,
  authorAttributions: z.array(z.object({
    displayName: text,
    uri: httpsLink.nullish(),
  })).default([]),
})
const upstreamPlace = z.object({
  id: placeId,
  displayName: z.object({ text }),
  formattedAddress: text.optional(),
  primaryTypeDisplayName: z.object({ text }).optional(),
  googleMapsUri: mapsLink,
  attributions: z.array(z.object({
    provider: text,
    providerUri: httpsLink.nullish(),
  })).default([]),
  photos: z.array(z.unknown()).default([]),
})
const searchResult = z.object({
  places: z.array(z.unknown()).default([]),
  nextPageToken: pageToken.optional(),
})

const searchQuery = z.object({
  q: z.string().trim().min(3).max(160),
  pageToken: pageToken.optional(),
})
const photoQuery = z.object({ ref: photoRef })
const media = z.object({ photoUri: z.url({ protocol: /^https$/ }) })
const worker = new Hono<{ Bindings: Env & { GOOGLE_PLACES_API_KEY?: string } }>()
const noStore = { 'Cache-Control': 'private, no-store' }

const errorBody = (code: string, message: string) => ApiError.parse({ error: { code, message } })

// Secondary per-isolate guard; enforce project-wide usage caps in Google Cloud.
const clients = new Map<string, number>()
let resetAt = 0
let total = 0
function withinQuota(client: string) {
  const now = Date.now()
  if (now >= resetAt) {
    resetAt = now + 60_000
    total = 0
    clients.clear()
  }
  const count = clients.get(client) ?? 0
  if (total >= 90 || count >= 12) return false
  total++
  clients.set(client, count + 1)
  return true
}

worker.use('*', async (c, next) => {
  c.header('Cache-Control', noStore['Cache-Control'])
  if (!c.env?.GOOGLE_PLACES_API_KEY?.trim()) {
    return c.json(errorBody('GOOGLE_PLACES_DISABLED', 'Live Google Maps search is not configured.'), 503)
  }
  await next()
})

const clientId = (value?: string) => value || 'local'
const safeFetch = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(6500) })

worker.get('/search', async (c) => {
  const query = searchQuery.safeParse(c.req.query())
  if (!query.success) return c.json(errorBody('INVALID_QUERY', 'Enter a valid search.'), 400)
  if (!withinQuota(clientId(c.req.header('cf-connecting-ip')))) {
    c.header('Retry-After', '60')
    return c.json(errorBody('RATE_LIMITED', 'Search limit reached. Try again in a minute.'), 429)
  }

  const { q, pageToken } = query.data
  try {
    const response = await safeFetch(api + '/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': c.env.GOOGLE_PLACES_API_KEY ?? '',
        'X-Goog-FieldMask': mask,
      },
      body: JSON.stringify({ textQuery: q, pageSize: 20, ...(pageToken ? { pageToken } : {}) }),
    })
    if (response.status === 429) {
      return c.json(errorBody('RATE_LIMITED', 'Google Maps quota reached. Try again later.'), 429)
    }
    if (response.status === 400 && pageToken) {
      return c.json(errorBody('PAGE_EXPIRED', 'Run the search again to get fresh results.'), 400)
    }
    if (!response.ok) throw new Error('Provider request failed')
    const upstream = searchResult.parse(await response.json())
    const seen = new Set<string>()
    const places = upstream.places.slice(0, 20).flatMap((record) => {
      const parsed = upstreamPlace.safeParse(record)
      if (!parsed.success || seen.has(parsed.data.id)) return []
      const p = parsed.data
      seen.add(p.id)
      const candidate = p.photos.map((photo) => upstreamPhoto.safeParse(photo))
        .find((result) => result.success && result.data.name.startsWith('places/' + p.id + '/photos/'))
      return [{
        id: p.id,
        name: p.displayName.text,
        address: p.formattedAddress ?? null,
        category: p.primaryTypeDisplayName?.text ?? null,
        googleMapsUri: p.googleMapsUri,
        attributions: p.attributions,
        photo: candidate?.success ? { ref: candidate.data.name, mapsUri: candidate.data.googleMapsUri, authors: candidate.data.authorAttributions } : null,
      }]
    })
    return c.json({ places, nextPageToken: upstream.nextPageToken ?? null })
  } catch {
    return c.json(errorBody('GOOGLE_PLACES_UNAVAILABLE', 'Google Maps search is temporarily unavailable.'), 503)
  }
})

worker.get('/photo', async (c) => {
  const query = photoQuery.safeParse(c.req.query())
  if (!query.success) return c.json(errorBody('INVALID_PHOTO', 'Invalid photo reference.'), 400)
  if (!withinQuota(clientId(c.req.header('cf-connecting-ip')))) {
    c.header('Retry-After', '60')
    return c.json(errorBody('RATE_LIMITED', 'Photo limit reached. Try again in a minute.'), 429)
  }
  try {
    const resource = query.data.ref.split('/').map(encodeURIComponent).join('/')
    const response = await safeFetch(api + '/' + resource + '/media?maxWidthPx=640&skipHttpRedirect=true', {
      headers: { 'X-Goog-Api-Key': c.env.GOOGLE_PLACES_API_KEY ?? '' },
    })
    if (!response.ok) throw new Error('Photo reference is no longer valid')
    const target = new URL(media.parse(await response.json()).photoUri)
    if (target.username || target.password || target.port ||
        !/^(?:[a-z0-9-]+\.)*(?:googleusercontent\.com|gstatic\.com)$/.test(target.hostname)) {
      throw new Error('Unapproved Google image host')
    }
    // Stream bytes and don't forward the Google API key to the image host.
    const image = await safeFetch(target.toString())
    const contentType = image.headers.get('Content-Type')?.split(';')[0] ?? ''
    if (!image.ok || !image.body || !/^image\/(jpeg|png|webp|avif|gif)$/.test(contentType)) {
      throw new Error('Invalid photo response')
    }
    return new Response(image.body, {
      headers: { ...noStore, 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff' },
    })
  } catch {
    return c.json(errorBody('GOOGLE_PHOTO_UNAVAILABLE', 'Photo unavailable. Refresh the search to try again.'), 404)
  }
})

export const googlePlaces = worker
