# Wayfinder API contract (current)

Source of truth: [shared schemas](../packages/shared/src/index.ts) and the validated Worker handlers in `apps/api/src/`. No client-side provider secrets. All responses are validated; errors use `ApiError` ({ error: { code, message } }). Examples below are route descriptions, not new endpoints.

Development base: `http://10.0.2.2:5173` (Android emulator); production uses the existing configured Worker. HTTPS in standalone web/mobile builds.

| Method / route | Inputs / result |
|---|---|
| GET /health | { ok: true } |
| GET /cities?q= | 3–100 characters; mapped settlements, schools, stations, addresses and POIs. { cities: [{ name, region, location: LatLng, source: "osm" }] } (max 8). |
| GET /places/search?q=&lat=&lng=&kind= | Validated coordinates and 1–100 character query and optional stay/meal/nature kind; `PlacesResponse`. |
| GET /places/top?city=&lat=&lng=&kind= | Optional kind: stay, meal, nature; `PlacesResponse`. OSM/Geoapify provider cache and attribution. Explicit fixture mode only. |
| POST /maps-link | Explicit short Google Maps URL; max three restricted redirects, returns { url } only for an approved long Maps link. No final HTML fetch, no arbitrary hosts, no cache. Client requires explicit pin coordinates. |
| GET /map/* | Restricted public OpenFreeMap style, TileJSON, vector/raster tiles, fonts and sprites; only allowlisted paths; bounded zoom and separate rate budget. No bulk downloads; offline route sketch fallback. |
| GET /roads?lat=&lng=&toLat=&toLng= | { km, minutes, points: LatLng[2..150], tolls: boolean/null }; road shape and approximate travel duration, not a current traffic guarantee. |
| GET /google-places/search?q=&pageToken= | Online-only provider-specific results: place identity, address, category, attribution, Maps URI and optional photo metadata; nextPageToken. No long-term cache or Google pins on a third-party map. Disabled without configured key. |
| GET /google-places/photo?ref= | Restricted resource format and approved upstream image hosts; streamed photo with no-store headers. No Google key in client. |
| POST /cloud/auth/signup or /login | Email/password; { token: string/null }. Account confirmation callback /cloud/confirmed. Only optional cloud backup requires sign-in. |
| GET /cloud/backup | Bearer account token; caller-owned snapshot { plans, updated_at } or null. |
| PUT /cloud/backup | Bearer account token; validated limited trip snapshot (max 100 trips/900 KB); does not include tickets, pins, private notes, booking refs or transfer/quick-plan metadata. |
| DELETE /cloud/backup | Bearer account token; deletes caller's backup only. |
| GET /group/ | No-login browser viewer, credentials in URL fragment, no external scripts. |
| POST /group/create/:id | Owner capability token; viewer/collaborator capability inputs, strict document projection. |
| POST /group/read/:id | Role-specific Bearer capability; { role, revision, document, expires }. |
| POST /group/update/:id | Owner token; document + revision. |
| POST /group/toggle/:id | Collaborator/owner capability per server policy; eligible item ID, done, revision. |
| POST /group/revoke/:id | Owner token; revokes access. |

## Guardrails
- Geographic provider calls use restricted server-side credentials, bounded inputs, validated output, timeouts and rate limits. A missing provider or connection is an explicit unavailable response. Never invent schedules, seats, ratings or fares; Google content remains online and policy-gated.
- OSM/Geoapify cache is limited to permitted source records; never cache personal tickets, account/group API replies or protected Google content. Service worker caches same-origin public static shell only.
- Group responses are no-store, no-referrer and noindex; strict document shape and database role/revision enforcement. Existing sharing is capability-based, not account-linked; future shared-ticket access needs independent auth/revocation tests, separate contract.
- Shared Zod types retain existing required fields and semantics. Optional future fields (including isLocked, anchorType, dayType, bookingStatus) are **contract requests**, not silently added to shared payloads. Current pin/anchor/booking support uses local metadata and derived values.
- Changes require documented input/output, compatibility and source/license/permission/privacy evaluation, tests and separate reviewed PR when touching shared contracts.

### M3 review-only additions

- Conditional backup PUT and DELETE accept X-Wayfinder-Revision (new clients); an unmatched exact revision returns 409 rather than replacing or deleting another device’s newer snapshot. Existing clients without the header retain compatibility behavior.
- POST /cloud/auth/google/start accepts an allowlisted callback and S256 challenge; POST /cloud/auth/google/exchange exchanges a code plus verifier and returns an account token/email only after Supabase validates it. Google provider must be configured externally.
- Static /share/<group-id>#<viewer-secret> forwards to Worker viewer without opening a local database. Public viewer results expose itinerary only, no member auth or ticket storage access via capability links.
- POST /account-group/:action/:gid uses a real Supabase bearer session for account owner claim, one-use invitation, member list/role read, progress toggle, invite/revocation, ticket reservation/publication/revocation and orphan list. Separate authenticated Storage bucket RLS; no signed/public file URL. GET/POST/DELETE /account-group/ticket/:gid/:id/:ext forwards caller JWT to private Storage, validates extension/signature/4 MiB cap and returns no-store binary data or explicit error.
- The additive account membership migration is not deployed; production provider/auth/storage behavior requires independent security and separate-account verification before public rollout.

### Optional M4 smart endpoints
- `GET /smart/weather?lat=...&lng=...`: fixed Open-Meteo forecast provider, seven local dates, nullable high/low/rain/code; includes server check time. No live alert guarantee, no weather-based automatic itinerary edits. Invalid coordinates return 400; unavailable/malformed forecast returns 503. Free noncommercial use only; provider limits apply.
- `GET /smart/video-title?id=<11-character YouTube ID>`: fixed public YouTube oEmbed endpoint; returns only title on success. The user confirms coordinates manually; no media downloads, location inference, private post access or arbitrary redirects. Instagram manual fallback until authorized metadata access exists.
- OCR, expense ledger and delayed visit constraints are local-only; no new shared wire schema or public/private ticket exposure.
