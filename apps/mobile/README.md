# Wayfinder preview

Wayfinder opens without an account. The trip library lives in SQLite on the device. The preview uses the [hosted Worker](https://api.renish474.workers.dev/health) for place discovery, road routing, group links and optional account backups. You can close Metro and your laptop when using a standalone APK.

## Install or update on Android

1. Download the APK from the [1.1.1 Android preview](https://expo.dev/accounts/renishhh/projects/trip-planner/builds/1dc2a39d-c824-49f8-98bd-b4526f86d83f) on your phone. Open the download and choose **Install** or **Update**. This build adds native PDF support.
2. Keep the existing app installed. If Android reports a conflicting signature, stop before uninstalling. A locally signed development build requires an update signed with the same development key to keep its local files.
3. Launch while connected. In **My Trips**, tap **Online** or the connection status, then **Check for updates**. Tap **Restart and apply** when ready. The panel shows the runtime and update ID. Future compatible preview updates also download at startup.
4. A Git push alone does not publish app updates. A new native module requires another APK and runtime version.

If the Android emulator cannot resolve the Worker host while your Mac is online, close that emulator and run `scripts/start-emulator.command`. It starts the existing AVD with explicit DNS servers for this session. Override them with `EMULATOR_DNS` on networks with their own DNS. The script preserves app data.

## Plan a trip

- **New Trip** supports multiple stops, suggested nights, dates, pace and travelers. **Explore** can start a trip from a route or place.
- **Places** searches around your destinations. Add places and select **Auto-Optimize** to schedule the days. Use **Timeline → Edit** to enter a visit length or known opening hours. Check any unscheduled stops. Savings compare estimated sightseeing travel times, excluding transfers.
- **Travel → Bookings** connects each segment to its transport, meal and stay. Save a road route to search for food along the drive. Enter your own fuel price, mileage and toll amount. Lodging scores use average straight-line distance to selected sights. Check the final service, price and payment directly with the booking provider.
- **Travel → Checklist** tracks preparation, confirmation and trip progress. Mark places visited on the timeline. **Map** contains an offline route sketch. Opening external directions requires a maps app or browser.

The [OSM opening-hours format](https://wiki.openstreetmap.org/wiki/Key:opening_hours) includes calendar exceptions. The Worker reads supported weekly intervals and leaves complex or missing hours unknown. Check local exceptions with the venue. The bundled timetable covers selected station pairs on trains [12015](https://erail.in/train-enquiry/12015), [12016](https://erail.in/train-enquiry/12016), [12985](https://erail.in/train-enquiry/12985), [12991](https://erail.in/train-enquiry/12991), [12992](https://erail.in/train-enquiry/12992), [12007](https://erail.in/train-enquiry/12007) and [12008](https://erail.in/train-enquiry/12008). It is a December 2026 snapshot. Verify service on the actual travel date with IRCTC.

## Prepare for loss of signal

1. Attach unlocked PDF, JPG or PNG files up to 15 MB to a journey, meal, stay or the general **Vault**. Keep your originals. Attachments live in the device's private app directory. They are excluded from Wayfinder backups, group links and itinerary exports.
2. Select **Travel → Vault → Save offline PDF**. Rebuild the snapshot after changes. It includes the current schedule and checklist. The attached tickets remain separate in the vault.
3. Open your files once and check the available ticket count. With airplane mode on, reopen the trip and verify the timeline, route sketch, checklist and tickets. New online searches and live group updates resume when the connection returns.

## Share safely

**Travel → Group** publishes a limited itinerary for 14 days. Including the checklist is optional. Anyone holding a viewer link can read the plan. A collaborator link also allows updating visit and task checkmarks. Avoid personal details in titles, stay names and shared tasks. Only the creating device holds the owner key. Use **Revoke both links** there before deleting a shared trip or switching devices. Progress refreshes about every 20 seconds while the trip is open and active.

**Travel → Vault → Text** opens the share sheet for WhatsApp or another app. **PDF** shares the schedule. Both omit the checklist and attachments. **Cloud backup** on the home screen separately saves trips, bookings, places and checklists with your consent. The preview uses Supabase team email for registration. Sign in again after restarting. Restoring creates a new local copy, without group permissions or tickets.

## Develop and verify

From the repository root with Node.js 24 and npm:

```sh
npm ci
CI=1 npm run check:builds
```

This runs the test suite, mobile lint and type checks, the Cloudflare Worker build,
and standalone JavaScript bundle exports for Android and iOS in
`apps/mobile/dist/build-check`. It neither publishes updates nor generates a signed APK/IPA.

To create an installable preview APK with the existing signing key, sign in to the
Wayfinder EAS project, then run from `apps/mobile`:

```sh
npx eas-cli build --platform android --profile preview
```

Do not replace the existing signing key for an upgrade. For Google Maps live
search, configure and deploy the Worker as described in [Google Places setup](../../docs/GOOGLE_PLACES.md)
before distributing the preview.

Use a native build with the local WayfinderPdf module, expo-print and expo-sharing. Keep all provider keys in the Worker. Only the public API URL belongs in the mobile environment. Use a fresh export directory to preserve any APKs under `dist/preview`.
