# Wayfinder — all-in-one trip planner

**Goal:** turn an origin, one or more destinations and dates into a realistic, editable, offline trip plan in under a minute for ordinary single-city trips. Planning stays guest-first; booking is an external handoff, not a payment platform. The generated Plan is the default. Advanced controls are progressive disclosure, never a required wizard.

## Architecture and platform boundaries

- npm workspaces: `apps/mobile` (Expo Router, React Native + Web), `apps/api` (Hono / Cloudflare Worker), `packages/shared` (validated Zod contracts), `packages/optimizer` (pure TypeScript offline route calculation), `supabase` (versioned SQL and access tests).
- Native identity: Android/iOS `com.renish.tripplanner`, scheme `tripplanner`. Preserve existing signing and stored trips; native dependency changes require a new compatible build, not an OTA.
- Native local library: Expo SQLite and file-system ticket copies. Web: SQLite WASM/OPFS where supported; atomic IndexedDB-backed snapshots on Apple touch browsers; one tab writer lease; IndexedDB ticket files; static-shell service worker for previously loaded offline trips. No clearing storage or silent merge.
- Existing Worker proxies OSM/Geoapify discovery, city/POI lookup and road routes. Live Google Places search/photos are optional online-only, currently disabled without the restricted secret and a reviewed quota/policy setup. Never cache Google photo/results in offline plans or display Google Places API results over a third-party map.
- Local planning is free: optimizer, drafts, all times and user selections work without login. Cloud backup is optional email auth; existing snapshots use explicit restore-as-copy, conflict protection and RLS. Group links have role-scoped capability tokens, expiry/revocation and an intentionally limited projection. Private files, prices/references, notes and device-only reminders stay local. Do not advertise Google auth or per-ticket sharing until implemented and verified.
- Web release: Vercel static export from repository root; existing Worker/Supabase only. Native debug via Metro/emulator, signed APK/iOS build only on request. No new paid hosted resource.

## Experience

1. **Generate:** From, To, dates, optional travel mode and return; optional group size, pace, intermediate stops and Smart Split Stay. Show real suggested attractions and known reference timetable or explicit provider search, never invented transport availability. Reserve time for transfers, rest, uncertain arrivals and return journey.
2. **Plan:** One chronological summary with directions to boarding/arrival, day visits and accommodations/booking links. Timeline, Places, Travel, Stays, Map, Group and Vault are advanced editors. Show whole route, day types, visit duration, travel estimates, readiness, accessible actions; no forced login.
3. **Book:** external provider search/opening; pending record until the traveler confirms; contextual private PDF/image vault. No transaction, live seat or fare verification claims. Buffer assumptions and time-zone limitations are explicit.
4. **Run:** Today/next and progress, offline pack, checklist, share a deliberately limited itinerary and group progress. Full user-owned data is local/offline. Map basemap may require network; keep an offline route visualization available without tiles. Do not silently replace edits or pins; preview, apply and undo.

## Milestones and gates

| Gate | Acceptance |
|---|---|
| Foundation | Workspace names/identity verified; source contracts documented; reproducible locked builds; storage/platform adapters; no secret, schema or signing regressions. |
| M1 | Generate trip and add/edit route, preview/undo, pinned visit preserved, opening-hours conflict handled, chronological timeline, interactive geographic map + offline fallback, narrow/wide navigation, reopen offline. |
| M2 | Four travel modes; verifiable provider links; real door-to-door assumptions/overnight stay; food/stay planning; pending booking and private ticket retained after restart. Shared files require verified authenticated access/revocation. |
| M3 | Role-authorized sharing and backup/merge, no private data in public view; offline checklists and today/next; physical Android/iOS and mobile/desktop web QA. |
| M4 | Reflow unlocked stops with preview/undo; confirmed OCR; settlement, weather/emergency source evidence, recap, restricted social-link imports. |

See [milestone audit](IMPLEMENTATION_AUDIT.md), [delivery phases](WAYFINDER_PHASES.md), [API contract](API_CONTRACT.md), [design](DESIGN.md), [local development](LOCAL_DEVELOPMENT.md) and [web deployment](WEB_DEPLOYMENT.md).

## Contract discipline

Existing `Trip`, `Destination`, `Place`, `ItineraryItem` and optimizer schemas are the compatibility boundary. Current pins, arrival/hotel anchors, computed day types and booking state belong to local kit/derived UI, not redundant fields in shared API payloads. Proposed optional `isLocked`, `anchorType`, `dayType`, `bookingStatus` require a separate contract PR with migration/round-trip/privacy tests before changing shared types. Keep old snapshots readable and never leak local booking details in public sharing.
