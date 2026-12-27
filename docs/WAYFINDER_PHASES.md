# Wayfinder delivery plan

The current milestone is an Android emulator review. Use [the local workflow](LOCAL_DEVELOPMENT.md) and the repository [agent instructions](../AGENTS.md). Keep the signed phone version unchanged until the owner explicitly asks for a release.

## Phase 1 · Build a realistic route

**Available for review** — Set up a multi-stop trip as a guest, choose a pace and add sights. Paste a full Google Maps link containing coordinates in Places. Review each changed visit and the estimated travel minutes before applying a route. Use Edit on Timeline to set a timed entry or pin its current start. A conflicting edit should explain what to change and leave the saved plan intact.

**Acceptance check** — Select two sights, apply the route and immediately undo. Apply again, pin one sight, add another and close the preview. The existing route stays visible and the new selection remains unscheduled. Apply again and restart the app. The pinned date and time should be unchanged. Undo is one step in the current session, until another trip edit.

**Next** — Drag reordering with accessible alternatives, a full geographic map with day layers, short Maps link resolution through a restricted backend, and richer search across all editors. Current link import uses explicit pin coordinates only. It ignores camera centers and never follows redirects.

## Phase 2 · Connect journeys, stays and bookings

**Available for review** — Travel, Transport and Stays read one set of journey records. Train, bus, flight and hotel searches create pending entries before the browser opens. Return any time to enter ticket times, a private reference and optional attachments. Confirmations are entered by the traveler. Wayfinder does not check payment or live availability.

**Acceptance check** — Pick an overnight journey, verify the adjusted hotel check-in date and confirm no sight is placed before arrival plus the exit allowance. Open a booking site, return without purchasing, restart, then find the pending record. Removing the record must leave files in the vault. Test with invented references on a local sample trip only.

**Estimates** — Allow 120 minutes before a flight and 45 after, 30 and 15 for rail, 20 and 10 for buses. These are planning assumptions. An earlier clock time means next-day arrival in the same time zone. No duration is inferred for a missing transit arrival.

**Next** — Incoming Android and iOS file sharing, verified group access for individual tickets, richer train coverage, EV planning, food readiness evidence, multi-day services and time zones. Keep attachments private until authenticated access and revocation tests pass. Never add private details to journey fields, public URLs or group documents.

## Phase 3 · Run the trip offline and coordinate

**Available for review** — Confirming adds preparation tasks based on travelers and saved logistics. Travel and the Checklist tab show the same list. Migrated device-only reminders retain their state and stay out of sync. Daily and trip progress reflect visited stops. Add private visit notes in Edit, then refresh the offline PDF to include notes, stop coordinates and tasks. Files remain in the private vault.

**Acceptance check** — Tick a task in Checklist, open Travel and verify the same task. Restart, then check day and trip totals. With the bundle loaded, test offline access to the schedule, task changes and a previously imported PDF. Verify shared text and PDFs exclude notes, references, files and tasks.

**Data boundary** — The current optional cloud backup covers trip details, journeys, stays, sights and eligible tasks. Pins, booking records, references, private notes, migrated reminders and files stay local. Restore a separate copy to avoid overwriting a guest trip. A connected group can receive opted-in tasks and visit progress. Local edits take priority over a conflicting remote toggle since the last sync.

**Next** — Verify account linking and explicit merge choices, access revocation and two-device conflict recovery. Complete signed Android upgrade, airplane-mode and iOS parity testing before release. Exercise each privacy boundary with separate accounts.

## Phase 4 · Add intelligence after the core is stable

Start with a previewable running-late adjustment that respects pinned times and can be undone. Then evaluate on-device ticket extraction with confirmation, expense splitting, weather, verified emergency resources, trip recaps and social link import. Each needs its own privacy, cost and accuracy review.

## Small tasks for Dot

Choose **one row per branch**. Paths below are relative to `apps/mobile/src` unless stated. These are independent follow-ups, not completed changes.

| Task | File | Done when |
| --- | --- | --- |
| Long place names | `components/PlaceCard.tsx` | Two-line names and enlarged text leave the add button readable and tappable. |
| Search feedback | `components/DiscoveryStatus.tsx` | Cached, unavailable and live results have distinct, short labels. Keep provider credits. |
| Vault empty state | `app/(tabs)/vault.tsx` | Explain where to attach a first ticket and how to find it again. Preserve the trip filter. |
| Map legend | `app/trip/[id]/map.tsx` | Explain numbered stops and estimated distances without implying live navigation. |
| Checklist accessibility | `components/TravelKit.tsx` | Screen readers announce the task, checked state and remove action separately. Verify large text. |
| Group readiness | `components/GroupReadiness.tsx`, `components/GroupPanel.tsx`, `components/TravelKit.tsx`, `services/groupReadiness.ts` | Surface saved trip gaps for visits, transport, stays, booking records and preparation tasks; shortcut to relevant editor; never imply live verification or share private data. |
| Group budget check | `components/GroupBudgetCheck.tsx`, `components/GroupPanel.tsx`, `services/groupBudget.ts` | Compare two manually entered INR quotes, exact per-friend shares, optional cap and fixed-quote dropout scenario. No saved expenses, booking, sync or new dependencies; explicit share only. |
| Search link tests | `apps/mobile/tests/mapsLink.test.mjs` from repo root | Add tests for encoded spaces, negative coordinates, missing longitude and deceptive hosts. No network calls. |
| Manual regression notes | `docs/` from repo root | Record steps, expected results and local Android screenshots for a sample trip. Remove personal data. |

### Copy this into Dot

> Start from the latest integrated Wayfinder branch. Read AGENTS.md, apps/mobile/AGENTS.md and docs/LOCAL_DEVELOPMENT.md first. Work only on the selected row in docs/WAYFINDER_PHASES.md. Use a separate feature branch and worktree if another workspace is active. Preserve the current design tokens, guest access, local data and offline behavior. Use the local Android emulator and Metro. Do not change dependencies, credentials, app identity, contracts or storage. Do not deploy, publish an update, queue a cloud build or push to main. Run mobile TypeScript, Expo lint and the repository tests. Report the changed files, what you verified, and any remaining issue. Open a draft PR for review.

Leave optimization logic, storage migrations, sync, ticket security, API changes, native configuration and release signing with the core team.
