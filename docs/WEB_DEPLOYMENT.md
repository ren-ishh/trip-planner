# Wayfinder on the web

The Expo web app uses the same guest-first itinerary, journeys, group tools, design tokens and local data model as the native app. It is a browser-local library, not an automatic cross-device merge. Existing mobile data and release credentials remain unchanged.

## Build, preview, deploy
- Install the locked workspace dependencies at repository root with `npm ci`.
- Run `npm run build:web --workspace=mobile`. The export and web-shell preparation script create `apps/mobile/dist`.
- Vercel: import this repository at root, framework Other, install `npm ci`, build `npm run build:web --workspace=mobile`, output `apps/mobile/dist`, Node 24.x. Root `vercel.json` supplies routing and cross-origin isolation headers needed by SQLite/WASM.
- Use the reviewed web branch for the separate web release. Do not create an Expo OTA or native build for a web deployment, and do not merge the core or web branches to main without review.
- The browser connects to the existing public Cloudflare Worker at the default URL. No provider credentials are built into the client. Search, cloud backup, and group sync rely on that Worker and the existing backend; hosting the browser does not provision another database.

## Browser-specific behavior
- SQLite persists in this browser profile. Use a current HTTPS browser supporting WebAssembly and Web Locks. Desktop browsers use OPFS when available; Apple touch browsers use atomic SQLite snapshots in IndexedDB. Only one active Wayfinder tab per profile is allowed to protect the local database; close other tabs and retry if necessary. Browser storage may be lost if site data is cleared or storage is evicted.
- Once its static shell has been cached, the application can reopen saved trips offline, including direct trip links. The service worker only caches the site's own published static assets; it never caches group API replies, cloud backups, or private ticket bytes. Live services still need connectivity.
- The ticket vault stores local PDF/photo copies in browser IndexedDB, not a cloud bucket. PDF preview depends on the browser viewer; download the copy if needed. Download the self-contained itinerary HTML or open the browser print view and choose Save as PDF. Shareable itinerary output excludes private notes, tasks, ticket files, and references.
- Group keys remain in browser profile storage, not a native keychain. Revoke links before removing a trip or clearing browser data; links expire after 14 days. Only intentionally shared group documents and separately opted-in cloud backups leave the local browser.
- Production deploys of this web branch do not alter the existing Android/iOS package, runtime, signing, or installed data.
