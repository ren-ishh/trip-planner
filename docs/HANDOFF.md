> **Historical snapshot only (10 Dec 2026).** This file contains outdated scaffold status and historical setup commands; do not execute them as current instructions, especially the uninstall/rebuild steps. For the current integrated state and pending gates, read [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md), [PROJECT_SPEC.md](PROJECT_SPEC.md), [API_CONTRACT.md](API_CONTRACT.md), and [LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md). Preserve the existing installed app identity and personal trip data.

# HANDOFF: Trip Planner (state as of 2026-12-10)

## Project
All-in-One Trip Planner. Android APK first, iOS-ready. 2 devs. $0 stack. Guest-first auth (no login until Milestone 3).
Full product + architecture specs: docs/PROJECT_SPEC.md (currently EMPTY, paste from planning chats).

## Repo
- GitHub: https://github.com/ren-ishh/trip-planner (private), branch `main`
- Root: npm workspaces `apps/*`, `packages/*`, `"private": true`
- Agents read root AGENTS.md first.

## Layout (actual)
trip-planner/
- package.json            workspaces root
- AGENTS.md               rules for all coding agents
- .gitignore              node_modules, .env*, !.env.example, android, ios, .expo, .wrangler, *.apk
- README.md               EMPTY
- docs/PROJECT_SPEC.md    EMPTY
- docs/API_CONTRACT.md    endpoint list (filled)
- docs/HANDOFF.md         this file
- supabase/migrations/001_initial_schema.sql   EMPTY (10 tables go here)
- apps/mobile             Expo SDK 58, default template, Expo Router at src/app/ (template screens only)
- apps/api                @trip/api, Cloudflare Workers (create-hono "cloudflare-workers", Vite + cloudflare.config.ts), src/index.ts hello world
- packages/shared         @trip/shared, Zod schemas = SOURCE OF TRUTH for all types (filled, 120 lines)
- packages/optimizer      @trip/optimizer, stub `optimize(input)` throws "not implemented"; vitest + typescript installed; optimizer.test.ts EMPTY

## Decisions (differ from first draft tree)
- API = TypeScript on Cloudflare Workers (apps/api), NOT FastAPI/`backend/`. One language, shared Zod types.
- Route optimizer (balanced K-Means + nearest-neighbor + 2-Opt) = on-device TS in packages/optimizer (offline works).
- Shared schemas only in packages/shared. No duplicated types.
- Builds: local `npx expo run:android`, not EAS.
- Maps: MapLibre (no keys in APK). Google Places only via API proxy with cache. Check Google caching terms before caching Places content.
- DB/Auth/Storage: Supabase (free tier pauses after 7 days idle; 500MB DB; 1GB files). Anonymous auth, link to Google/email in M3.
- Router at `src/app/` (template uses
cd ~/dev/trip-planner
cat > docs/HANDOFF.md << 'EOF'
# HANDOFF: Trip Planner (state as of 2026-12-10)

## Project
All-in-One Trip Planner. Android APK first, iOS-ready. 2 devs. $0 stack. Guest-first auth (no login until Milestone 3).
Full product + architecture specs: docs/PROJECT_SPEC.md (currently EMPTY, paste from planning chats).

## Repo
- GitHub: https://github.com/ren-ishh/trip-planner (private), branch `main`
- Root: npm workspaces `apps/*`, `packages/*`, `"private": true`
- Agents read root AGENTS.md first.

## Layout (actual)
trip-planner/
- package.json            workspaces root
- AGENTS.md               rules for all coding agents
- .gitignore              node_modules, .env*, !.env.example, android, ios, .expo, .wrangler, *.apk
- README.md               EMPTY
- docs/PROJECT_SPEC.md    EMPTY
- docs/API_CONTRACT.md    endpoint list (filled)
- docs/HANDOFF.md         this file
- supabase/migrations/001_initial_schema.sql   EMPTY (10 tables go here)
- apps/mobile             Expo SDK 58, default template, Expo Router at src/app/ (template screens only)
- apps/api                @trip/api, Cloudflare Workers (create-hono "cloudflare-workers", Vite + cloudflare.config.ts), src/index.ts hello world
- packages/shared         @trip/shared, Zod schemas = SOURCE OF TRUTH for all types (filled, 120 lines)
- packages/optimizer      @trip/optimizer, stub `optimize(input)` throws "not implemented"; vitest + typescript installed; optimizer.test.ts EMPTY

## Decisions (differ from first draft tree)
- API = TypeScript on Cloudflare Workers (apps/api), NOT FastAPI/`backend/`. One language, shared Zod types.
- Route optimizer (balanced K-Means + nearest-neighbor + 2-Opt) = on-device TS in packages/optimizer (offline works).
- Shared schemas only in packages/shared. No duplicated types.
- Builds: local `npx expo run:android`, not EAS.
- Maps: MapLibre (no keys in APK). Google Places only via API proxy with cache. Check Google caching terms before caching Places content.
- DB/Auth/Storage: Supabase (free tier pauses after 7 days idle; 500MB DB; 1GB files). Anonymous auth, link to Google/email in M3.
- Router at `src/app/` (template uses `src/`).
- Contract: apps/mobile, apps/api, packages/optimizer depend on @trip/shared. Mobile also depends on @trip/optimizer.

## Environment (Dev A machine, macOS arm64, Apple M4)
- Node v24.21.0 (api template wants ^24.22.0: warning only; brew also has node 26.15.0, unused, do not switch)
- npm 11.19.0, JDK Temurin 17, Android SDK ~/Library/Android/sdk, ANDROID_HOME + PATH in ~/.zshrc
- AVD Medium_Phone_API_37.0, adb 37.0.3
- CLIs: gh 2.106.1 (ren-ishh), watchman, supabase 3.5.0, wrangler 4.172.1
- Docker NOT installed (needed only for local Supabase, Milestone 2)

## Gotchas
1. npm 11 `EALLOWSCRIPTS` breaks installs run by create-expo-app, `npx expo install`, create-hono. Workaround: let scaffold finish, then plain `npm install` from repo ROOT.
2. Run `npx expo ...` ONLY inside apps/mobile. Running it in root polluted root package.json (reverted once).
3. zsh: no `!` inside double quotes. Use heredoc `<< 'EOF'`.
4. Never `npm audit fix --force`.
5. `npm pkg set private=true` needs `--json` for boolean.
6. Emulator cannot reach Mac localhost: use http://10.0.2.2:5173. Real phone: `npm run dev -- --host` + LAN IP.
7. workerd/esbuild postinstall may be blocked: `npm install-scripts approve workerd esbuild` then `npm rebuild workerd esbuild`.
8. Paste heredocs one block at a time and verify with `wc -l`; a cut paste leaves empty files.

## Verified working
- expo-doctor 20/20
- First Android debug build OK (9m20s), app ran on emulator
- API dev server: `cd apps/api && npm run dev` -> http://localhost:5173
- Mobile deps: expo-sqlite, expo-file-system, expo-crypto, expo-secure-store, zustand, @tanstack/react-query
- apps/mobile/app.json: name "Trip Planner", slug "trip-planner", ios.bundleIdentifier + android.package = com.renish.tripplanner
- apps/mobile/.env.example: EXPO_PUBLIC_API_URL=http://10.0.2.2:5173 (copy to .env; .env gitignored)
- Workspace links ok: node_modules/@trip/{api,optimizer,shared}
- Contract files written: packages/shared/src/index.ts, packages/optimizer/src/index.ts (stub), docs/API_CONTRACT.md, AGENTS.md

## NOT confirmed / TODO
- Native rebuild with new app ID: in apps/mobile run `npx expo prebuild --clean` (answer n to dependency install), `adb uninstall com.anonymous.mobile`, `npx expo run:android`. Check app opens as "Trip Planner".
- app.json `"scheme": "mobile"`: planned change to "tripplanner".
- Milestone-1 placeholder files in apps/mobile/src not created.
- Teammate not invited: `gh api -X PUT repos/ren-ishh/trip-planner/collaborators/<username>`
- Worktrees for two agents not created yet.

## Next steps
1. Typecheck contract, commit, push.
2. Worktrees: `git worktree add ../tp-mobile -b feat/m1-mobile` and `../tp-backend -b feat/m1-backend`, `npm install` in each.
3. Agent A (folder apps/mobile): SQLite, identity.getCurrentUserId, api client with Zod parsing, tripStore, Trip Setup, places list + debounced search, timeline, on-device optimize call.
4. Agent B (folders apps/api, packages/optimizer, supabase): optimizer + vitest, 001_initial_schema.sql (10 tables), Hono /health /places/search /places/top /places/photo with cache, rate limit.
5. Rules: feature branches + PR, never edit packages/shared without a `contract` PR.

## Milestones
M1 setup, places, optimizer, offline timeline | M2 transport, food, stays, ticket vault | M3 confirm/checklists, offline pack, login, group share, iOS parity | M4 OCR, auto-shifter, expense splitter, weather
