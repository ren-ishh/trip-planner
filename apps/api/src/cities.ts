import { ApiError, LatLng } from '@trip/shared'
import { Hono } from 'hono'
import { z } from 'zod'

// Geoapify's unrestricted geocoder returns named features, settlements and
// addresses as well as cities. Not every record has a city/country.
const part = z.string().trim().optional().catch(undefined)
const feature = z.object({
  name: part,
  address_line1: part,
  address_line2: part,
  formatted: part,
  result_type: part,
  category: part,
  rank: z.object({
    confidence: z.number().min(0).max(1).optional(),
    match_type: part,
  }).optional().catch(undefined),
  suburb: part,
  district: part,
  street: part,
  city: part,
  county: part,
  state: part,
  country: part,
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
  datasource: z.object({ sourcename: z.literal('openstreetmap') }),
})
const payload = z.object({ results: z.array(z.unknown()) })
const output = z.object({
  cities: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        region: z.string(),
        location: LatLng,
        source: z.literal('osm'),
      })
    )
    .max(8),
})
const query = z.string().trim().min(3).max(100).refine(
  (value) => !/^(?:[a-z][a-z0-9+.-]*:\/\/|www\.|maps\.app\.goo\.gl|goo\.gl)/i.test(value),
)
const issue = (code: string, message: string) => ApiError.parse({ error: { code, message } })

// The geocoder can return a generic institution in another state even if the
// user specified a neighborhood. Match distinctive name/address terms rather
// than letting common words such as "school" overwhelm the geographic intent.
const generic = new Set([
  'government', 'govt', 'gov', 'senior', 'sr', 'secondary', 'sec', 'primary', 'higher',
  'high', 'public', 'municipal', 'school', 'college', 'university', 'hospital', 'clinic',
  'centre', 'center', 'station', 'railway', 'road', 'street', 'main', 'gate', 'building',
  'city', 'village', 'district', 'state', 'town', 'the', 'of', 'in', 'and',
])
const institution = [
  ['school', 'vidyalaya', 'vidyalay', 'विद्यालय'],
  ['university', 'universität', 'universite', 'universidad', 'universitet', 'universidade', 'vishwavidyalaya', 'विश्वविद्यालय'],
  ['college', 'collège', 'mahavidyalaya'],
  ['hospital', 'aspatri', 'aspatal', 'अस्पताल'],
  ['clinic', 'dispensary'],
]

function tokens(value: string) {
  // Keep non-Latin combining marks while accepting Latin accent variants.
  return value.normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
}

function alike(term: string, candidate: string) {
  if (term === candidate) return true
  if (/\d/.test(term) || /\d/.test(candidate)) return false
  if (term.length >= 3 && candidate.startsWith(term)) return true
  if (Math.min(term.length, candidate.length) < 5 || Math.abs(term.length - candidate.length) > 1)
    return false
  // One insertion, deletion, replacement or adjacent letter transposition.
  let i = 0
  while (i < Math.min(term.length, candidate.length) && term[i] === candidate[i]) i++
  if (term.length === candidate.length) {
    return term.slice(i + 1) === candidate.slice(i + 1) ||
      (term[i] === candidate[i + 1] && term[i + 1] === candidate[i] &&
        term.slice(i + 2) === candidate.slice(i + 2))
  }
  const longer = term.length > candidate.length ? term : candidate
  const shorter = longer === term ? candidate : term
  return longer.slice(i + 1) === shorter.slice(i)
}

function relevance(q: string, row: z.infer<typeof feature>, name: string) {
  const search = [...new Set(tokens(q))]
  const distinct = search.filter((term) => !generic.has(term) && (term.length > 1 || /\d/.test(term)))
  const label = tokens(name)
  const initials = new Set<string>()
  // Match official-name abbreviations, e.g. LPU = Lovely Professional
  // University. Only consecutive name words contribute; address words cannot.
  for (let start = 0; start < label.length; start++) {
    for (let length = 2; length <= 5 && start + length <= label.length; length++) {
      const phrase = label.slice(start, start + length)
      if (phrase.every((word) => /^[a-z]/.test(word)))
        initials.add(phrase.map((word) => word[0]).join(''))
    }
  }
  const nameHas = (term: string) => label.some((word) => alike(term, word)) || initials.has(term)
  const fields = tokens([
    name, row.address_line1, row.address_line2, row.formatted, row.suburb,
    row.district, row.street, row.city, row.county, row.state, row.country, row.category,
  ].filter(Boolean).join(' '))
  const has = (term: string) => nameHas(term) || fields.some((word) => alike(term, word))
  const confident = row.rank?.match_type === 'full_match' && (row.rank.confidence ?? 0) >= 0.9
  const matched = distinct.filter(has).length
  const nonLatin = !/\p{Script=Latin}/u.test(q) && /\p{L}/u.test(q)
  const kind = institution.find((aliases) => search.some((term) => aliases.includes(term)))
  // A real exact settlement name may omit its district in the provider's
  // address (e.g. Devala, Nilgiris). Keep that alternative with its returned
  // region, while requiring locality evidence for institution queries.
  const exactLocality = !kind && distinct.length === 2 && label.length === 1 &&
    label[0] === distinct[0] &&
    ['city', 'town', 'village', 'hamlet', 'locality', 'suburb', 'district'].includes(row.result_type ?? '')
  // A house number is a precise addressing constraint, not a fuzzy alias.
  if (distinct.some((term) => /^\d+$/.test(term) && !has(term))) return null
  // A full, high-confidence provider match can resolve alternate names and
  // writing systems. It cannot rescue a multi-word generic institution search
  // whose only distinctive locality/name term is absent.
  if (distinct.length && matched !== distinct.length &&
      !exactLocality && !(confident && (matched > 0 || search.length === 1 || nonLatin))) return null
  if (!distinct.length && !search.some(has) && !confident) return null
  const featureWords = tokens([name, row.address_line1, row.category].filter(Boolean).join(' '))
  if (kind && !kind.some((alias) => featureWords.some((word) => alike(alias, word))) && !confident)
    return null
  return distinct.filter(nameHas).length * 2 + matched + (exactLocality ? 1 : 0)
}

function mapResults(q: string, results: unknown[]) {
  const seen = new Set<string>()
  const ranked: { city: z.infer<typeof output>['cities'][number]; score: number }[] = []
  for (const raw of results) {
    const parsed = feature.safeParse(raw)
    if (!parsed.success) continue
    const row = parsed.data
    // Prefer the actual feature's label. Never silently shift an amenity or
    // building to the associated city's name or approximate its coordinates.
    const locality =
      row.result_type === 'city' ? row.city
      : row.result_type === 'suburb' ? row.suburb
      : row.result_type === 'district' ? row.district
      : row.result_type === 'street' ? row.street
      : row.result_type === 'county' ? row.county
      : row.result_type === 'state' ? row.state
      : row.result_type === 'country' ? row.country
      : undefined
    const name = (row.name || row.address_line1 || locality ||
      (!row.result_type ? row.city : undefined) || row.formatted)?.slice(0, 100).trim()
    if (!name) continue
    const score = relevance(q, row, name)
    if (score === null) continue
    const regionParts = [row.suburb, row.district, row.city, row.county, row.state, row.country]
      .filter((value): value is string => !!value && value.toLowerCase() !== name.toLowerCase())
    const region = (row.address_line2 ||
      [...new Set(regionParts)].join(', ') || row.formatted || '').slice(0, 300)
    const id = JSON.stringify([name.toLowerCase(), row.lat.toFixed(5), row.lon.toFixed(5)])
    if (seen.has(id)) continue
    seen.add(id)
    ranked.push({ city: { name, region, location: { lat: row.lat, lng: row.lon }, source: 'osm' }, score })
  }
  return output.parse({ cities: ranked.sort((a, b) => b.score - a.score).slice(0, 8).map(({ city }) => city) })
}

export const cities = new Hono<{ Bindings: Env }>()
cities.get('/', async (c) => {
  // Free-form address searches may be sensitive; do not persist raw queries in
  // shared caches. Credentials remain in Worker bindings.
  c.header('Cache-Control', 'no-store')
  const q = query.safeParse(c.req.query('q'))
  if (!q.success) return c.json(issue('INVALID_QUERY', 'Enter a place name of 3–100 characters.'), 400)
  if (c.env.PLACES_PROVIDER !== 'osm' || !c.env.GEOAPIFY_KEY)
    return c.json(issue('UNAVAILABLE', 'Location search is unavailable.'), 503)
  try {
    const params = new URLSearchParams({
      text: q.data,
      lang: 'en',
      format: 'json',
      limit: '8',
      apiKey: c.env.GEOAPIFY_KEY,
    })
    const response = await fetch('https://api.geoapify.com/v1/geocode/search?' + params, {
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw Error()
    const { results } = payload.parse(await response.json())
    const data = mapResults(q.data, results)
    c.header('X-Attribution', 'Geoapify | (c) OpenStreetMap contributors, ODbL')
    return c.json(data)
  } catch {
    return c.json(issue('UNAVAILABLE', 'Location search is temporarily unavailable.'), 503)
  }
})
