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
