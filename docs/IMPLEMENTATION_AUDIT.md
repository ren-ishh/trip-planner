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
