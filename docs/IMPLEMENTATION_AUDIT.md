# Current state audit — 28 Dec 2026 IST

Starting revision `906d976d5ed095bda115e4ace9c916734d070b48` (`feat/simple-trip-plan-dec27`, draft PR #27), latest integrated feature stack; main and signed app intact. Audit against the user's master checklist, source inspected before changes. Previous head had 124 repository tests pass, web build and two mobile-sized browser stories verified. Native Android/iOS device remains unverified because the Mac is offline. Status means implemented and supported, not a claim of physical-device or live-provider testing.

| Work item | Status | Evidence / missing delta |
|---|---|---|
| Foundation workspace/id/scheme | [SKIP — DONE] | package manifests, app.json; clean tracked source; preserve identity. |
| Web build + responsive platform adapters | [PARTIAL] | web export, PWA, SQLite WASM/IDB, native/web adapters; desktop split workspace still M1. |
| Project spec / API docs | [TODO] | project spec was empty, API docs had only 3 legacy endpoints. |
| Shared schemas | [PARTIAL] | core Zod types present; optional hooks need separate contract review; existing equivalent local fields. |
| M1 optimizer | [SKIP — DONE] | kmeans, sequence, hours, nights, plan preview/pin/undo; tests. |
| Places proxy | [SKIP — DONE] | OSM/Geoapify, validated schemas/caching, optional Google online-only and disabled. |
| App shell | [PARTIAL] | My Trips, search, bottom bar; wide trip workspace and mobile trip-nav refinement. |
| Trip setup | [PARTIAL] | auto-trip generation and optional multi-stop stepper/pace; accessible reorder and drag support. |
| Places discovery | [PARTIAL] | select, preview, search, full-pin Maps links; restricted short links, search consistency. |
| Timeline | [PARTIAL] | route review, pin/undo/hours conflict, visit toggles; day-type labels, move/reorder, richer map action. |
| Map | [PARTIAL] | RouteSketch day pins/route shapes, no geographic basemap, desktop sync. |
| Offline local persistence | [SKIP — DONE] | native sqlite, web atomic snapshots/OPFS and cache, tickets local; native smoke still required. |
| M2 Transport planner | [PARTIAL] | 4 modes, buffers, overnight, transfer points; full first/last mile time and time zones. |
| Transport providers | [PARTIAL] | reference trains and date filter, booking urls, fuel/toll; EV estimates missing. |
| Food & pit-stops | [PARTIAL] | en-route meal and map; readiness evidence, flagging and multiple stops. |
| Stays/centrality | [SKIP — DONE] | stay discovery, centrality, route anchor and redirect. |
| Booking/vault | [PARTIAL] | pending records, private PDFs/images/references, 15MB cap; compression, native incoming sharing, web drag/paste and verified shared-ticket auth missing. |
| M3 Confirmation/checklists | [PARTIAL] | checklists/confirm/edit in Travel/Vault; readiness refinements and live proof. |
| Live | [PARTIAL] | visited/done/progress, active status; clearer Today/Next. |
| Offline pack | [PARTIAL] | native private PDF and browser printable pack; device airplane mode evidence pending. |
| Auth/sync | [PARTIAL] | email backup, RLS, restore separately, conflict handling; linked guest/Google account and explicit merge. |
| Group sharing/export | [PARTIAL] | capability role links, viewer page, text and PDF output; account-based role permissions and separate-account privacy verification pending. |
| iOS/web parity | [PARTIAL] | web emulation verified; physical iOS/Android, desktop and keyboard accessibility gates. |
| M4 OCR | [TODO] | no extraction. |
| Running Late | [TODO] | timed-pin-aware manual adjust exists; dynamic reflow preview missing. |
| Expense splitter | [PARTIAL] | group budget cap/quotes/dropout estimator; actual expense settlement missing. |
| Weather | [TODO] | no verified weather alert. |
| Emergency essentials | [TODO] | no verified per-destination resources. |
| Memory recap / social links | [TODO] | no recap or safe link extraction. |

M1 first: retain one-step generation, improve macro/meso/micro clarity, manual order controls and geographic context. No shared-schema changes without a separate reviewed contract request. No production releases, new paid services, or native binary/OTA while validation is pending.

## Foundation review

Updated project specification, API documentation and current web storage behavior on PR #28. The shared core remains locked; optional wire hooks are a separate contract request, not required to render the existing local equivalents. Baseline tests/typecheck/lint/web export pass.

## M1 review (source/bundle verification)

- Manual destination reorder (drag handle and accessible arrow alternatives) keeps explicitly assigned nights with the city. Manual visit move previews same-city day/order, checks travel and hours/pins, records one-step undo, preserves arrangement during subsequent non-route edits. Exact pin/date checks are enforced. No new shared wire fields; optional `orderEdited` is local kit metadata.
- Macro route/readiness and arrival/transfer/return day labels, directions on visit cards, desktop Timeline + day-map pane. Existing mobile layout, core typography and design tokens unchanged; no wholesale rail or wizard redesign.
- Geographic map uses MapLibre GL JS 5.24.2 and MapLibre React Native 11.5.2, plus GeoJSON typings 7946.0.16. The existing route sketch remains available and automatically used if map style/connection/rendering fails. Map pins exclude Google Places API/fixture records. Data source: OpenFreeMap/OpenMapTiles/OSM through a bounded Worker proxy. No paid service or tile prefetch. Map style requests and proxy are not deployed by this branch.
- Explicit short Google Maps expansion through restricted Worker redirects; full pins still work offline, camera-only/deceptive links remain rejected. Category-scoped named search for food/stays, exact pin import, no fake provider entries.
- Verified 132 repository tests, workspace TypeScript, Expo lint, web export, Worker build, Android/iOS JS export. Browser at 390px and 1400px: generated trip, short-link response fixture, move/apply/undo, responsive timeline/map, MapLibre renderer/numbered markers with an isolated style fixture, offline sketch fallback; zero JS page errors or horizontal overflow. Real OpenFreeMap style and TileJSON were inspected separately. No claim of live Worker proxy or physical device verification.
- **Release gate:** MapLibre native config plugin changes require compatible local Android/iOS binaries, not OTA to existing installed builds. Do not publish changes until Mac/emulator and actual provider basemap are verified. Native dependency and API review remain necessary; no deployment or main push.

## M2 review (source/bundle verification)

- Per-leg optional first/last-mile minutes, explicit arrival date offset and destination UTC-offset difference; real elapsed duration, hotel nights, reflow windows and pending booking date use the same calculations. Unknown arrival stays unknown. Return leg is editable, with timing and local booking confirmation. Existing simple Plan and four-mode editor layout preserved.
- Optional EV range/reserve/charging duration estimates only; no invented charger availability or fuel charges. Reference train departure-window filtering. Booking records remain private; mismatched date/mode is flagged rather than reusing an old booking.
- Up to three meal checkpoints per drive, old meal data and legacy ticket parent preserved, per-slot directions and local user-entered readiness notes/flag. OSM does not supply verified restroom/parking/dietary reviews; label unknown until the traveler checks. No synthetic ratings/reviews.
- Browser file picker, drag/drop and paste, bounded client-side image compression, original PDFs unchanged; private IDB only. Native image compression uses SDK-compatible expo-image-manipulator and explicit incoming share-to-vault (one local PDF/JPG/PNG at a time) using expo-sharing config. Choose trip/leg/stay and confirm before copying; raw URLs are refused. No native publication or identity change.
- 135 tests pass; workspace typecheck/lint/web export and mobile-sized browser story (EV estimate, multiple pit stops, paste local ticket and reload) pass. Native share extension, actual Android/iOS compilation/device import and scan readability still require Mac testing.
- **Privacy gate:** per-ticket sharing stays disabled until account-bound membership and object-specific storage access/revocation are implemented in M3 and checked using separate users. No live Google review feed, payment, fare or charger API is implied. Native incoming share is experimental on iOS; use original file picker fallback.

## M3 account + live-trip implementation review

- Existing active-trip card and Plan show Today/Next Up, visited progress and a direct day editor. Browser offline readiness reads actual local ticket bytes and checks cached shell; private PDF functionality preserved.
- Optional email account backup now requires explicit keep-local/merge-as-copies decision if both libraries exist. Content-key deduplication avoids repeat copies; conditional PostgREST update compares the actual observed revision atomically (legacy API remains compatible). No private files/references sent to backup.
- Google sign-in code uses registered callback allowlist and PKCE; records account only after provider exchange. The live existing Supabase project must actually enable Google and register `tripplanner://oauth-callback` plus existing allowed HTTPS web callbacks with correct OAuth client ID/secret. No credential or provider change, live Google auth not claimed.
- Public read-only viewer at `/share/<group-id>#<viewer-secret>` redirects to the Worker without opening a local database. Viewer API response filters account/checklist progress and has no private tickets/references/prices. Public itinerary excludes arbitrary transport window notes.
- Separate account-bound groups: claim existing owner capability only once per account; independent hashed one-use viewer/collaborator invites, membership/revision checks, explicit revocation, scoped account UI. Per-ticket share/unshare requires signed-in owner, explicit consent and private Storage bucket with authenticated RLS, 4 MiB per object, 12 ticket metadata records per group and owner object cap. Public links cannot claim membership or fetch files. No signed/public object URLs, and revocation immediately stops future access (already saved copies cannot be recalled).
- Additive migration `20261227204711_wayfinder_account_membership.sql`: **review/test against local Supabase before applying**. Synthetic Postgres/PGlite role simulation exercised owner claim, single-use invites, unpublished and published file RLS, outsider and anonymous denial and member revocation. No production database changes; live Storage API, actual Supabase Auth users, Google provider, native share and iOS/Android behavior require separate verification. Expired-group object cleanup must be exercised before offering this to real users; private originals remain available.

M3 checks: 142 repository tests, workspace TypeScript, Expo lint, Worker/web builds and Android/iOS bundle exports passed. Browser tested live Start Trip → Today/Next Up → day timeline, public share redirect leaves capability in fragment, and synthetic signed-in collaborator invitation, progress toggle, authenticated ticket preview and close. Added explicit owner cleanup of expired/revoked cloud objects through Storage API. SQL fixture test passed in PGlite with separate owner, member, outsider and anon roles. These were isolated test data and mock provider/session responses; actual Supabase migration, OAuth configuration, two real account/Storage tests and native device verification are still release gates.

## M4 smart trip implementation review

| Module | Source status and evidence |
|---|---|
| Running late | Implemented: preview next unfinished day shift, recheck travel and hours, retain completed/pinned times, leave displaced places unscheduled and allow explicit apply + one-step undo. |
| Expense ledger | Implemented locally: equal participant subsets, exact paise arithmetic, net settlement suggestions, explicit private share. No payment or public export. |
| Weather | Implemented bounded fixed-origin Open-Meteo proxy and optional daily forecast check. Warn about potential outdoor conflicts; forecast is not an official warning. Destination-level forecast, not live microclimate or automatic rerouting. Test fixtures; actual Worker deployment and free-provider quota/terms review pending. |
| Emergency essentials | Implemented India-labeled 112 ([Ministry of Home Affairs](https://www.mha.gov.in/emergency-response-support-system-erss/)) and destination-specific nearby hospital/police Maps search. Maps require connection; no fabricated locations or phone numbers, no guarantee of verified facility opening. |
| Memory recap & social | Implemented completed-trip visited-place recap/share; strict HTTPS YouTube video IDs with official public oEmbed title only; Instagram URL recognizes inspiration but requires manual name and coordinate confirmation until authorized metadata access exists. No media fetch or place inference. |
| OCR | Implemented local English/Latin image and first-page PDF recognition. Native Android bundled ML Kit Latin model and iOS Vision in existing private PDF module; browser same-origin lazy Tesseract.js 7.0.0, English trained data and PDF.js 6.5.438. Explicit scan and review/autofill of unambiguous reference/time candidates only; seat/check-in are informational. Never automatically marks booked or changes times. Browser scanner may require an initial online load; itinerary/ticket files themselves remain offline. Native compilation/actual device recognition pending. |

Checks: 151 automated tests across shared planner, API and optimizer; TypeScript, Expo lint, Worker build and web export. 390px Chromium with synthetic provider responses validated emergency resource card, forecast, delay preview/apply/undo, expense split and reload without JS page errors. Actual browser OCR under the existing CSP successfully read a synthetic PNG and scanned first-page PDF, including PNR and departure time; only local static OCR assets requested. Native Kotlin/Swift recognition and MapLibre/share-extension compile and device smoke remain separate release gates. See M1–M3 evidence and provider/migration limitations above.

**Integration/release:** Foundation through M4 implemented on stacked branches for review, keeping existing visual tokens, default quick trip and app identity. The principal remaining limits are real provider coverage (no guaranteed live train/bus seat/fare API, review-derived pit-stop tags, authorized Instagram metadata), physical Android/iOS testing, live Supabase Auth/Storage/migration and actual Worker API verification. No main push, deployment, live DB write, OTA, EAS build or new paid account by this work. Do not confuse a passing JS export with a compiled native APK.

## Integration follow-up — 28 Dec 2026

- Reconstructed exact M4 Git tree `c05f1e19a601b5fee68423c453369d46844238ef` and installed the lockfile in an isolated cloud checkout. No source from a previous workspace was reused.
- Reproduced a cold-install browser OCR failure: the first tab's service worker was installed but did not control it. After a successful online PNG scan, the worker/model were cached but the loader and Tesseract module were not; in a fully offline reload, the saved booking and private file were readable but the scanner failed to load.
- Fixed first activation to claim clients after precaching and obsolete Wayfinder cache cleanup, without force-activating a waiting update. The scanner waits briefly for control if necessary, then proceeds online if control is unavailable. The cache key also fingerprints the worker generator; sensitive URLs, non-GET and cross-origin requests still bypass the cache.
- **Actual Chromium browser story (390×844, synthetic local ticket; explicit unavailable-provider fixture):** first online visit → From Delhi / To Jaipur / default five-day dates → generated real local-guide plan → pending train record → attach private PNG → scan → explicitly use recognized PNR and times → mark as booked → full offline reload → private reference and file persisted → rescan successfully. Repeated with a synthetic scanned first-page PDF: same result, including both PDF.js static modules cached. Offline Timeline route preview worked; public share URL redirected to an isolated fixture viewer with the capability only in its URL fragment, no app-shell or OCR request and no private reference in the URL. No booking provider opened, no real account/data written, zero JS page errors. Each file-type engine must be loaded online at least once; cache eviction can require reconnecting.
- 153 repository tests pass, including two new service-worker regression tests (claim order, versioned cache cleanup and OCR/privacy request allowlist). Mobile Expo lint, all workspace TS and web export pass. Earlier Worker/native JS exports remain valid for the unchanged native/Worker code.
- `npm audit --omit=dev`: 0 critical, 0 high, 4 moderate package entries, all tracing to `minimatch@10.2.6` via `@expo/fingerprint@0.22.0` and Expo 58.1.2. Registry remediation proposes a breaking Expo downgrade or incompatible dependency major; no forced dependency changes. Review upstream SDK-compatible remediation before release. This is not a claim that dependencies are vulnerability-free.
- Native setup references checked against [Expo SDK 58 Sharing](https://docs.expo.dev/versions/v58.0.0/sdk/sharing/) and [MapLibre React Native Expo setup](https://maplibre.org/maplibre-react-native/docs/setup/expo/); MapLibre v11 requires the new architecture and fresh local native compilation, not a JavaScript-only update. Native OCR/share and physical-device testing still pending. Actual provider coverage, Google OAuth setup, Supabase migration/Storage role tests and Worker deployment remain separate release gates. All changes stay on a draft feature branch.
