# Live Google Maps places and photos

**Explore → Live search** searches Google Places by city, category or free text. From a trip, the Places screen can open live search with its destination filled in. Existing OpenStreetMap discovery and offline itinerary storage remain separate.

- `GET /google-places/search?q=...&pageToken=...` uses Places API (New) Text Search with a field mask and up to 20 results per request. The app loads up to three pages per search, deduplicates by ID, aborts interrupted requests, and never searches automatically as someone types.
- `GET /google-places/photo?ref=...` accepts an official photo resource, requests a 640 px image only on tap, streams it with no-store headers, and never sends the API key to the image host. The app keeps Google results only in screen memory, shows the provider and photo credits and links to source photos. It uses no generated images, offline cache, or cloud photo storage for Google content.
- These are additive, online-only endpoints. The existing shared offline schemas and databases are unchanged.

## Enable the Worker

1. In your Google Cloud project, enable **Places API (New)** and link billing if required. Set low Places request quotas and a billing alert before enabling public traffic. Alerts alone do not cap spending. The Worker’s per-client and per-isolate guards are not a global quota.
2. Create a key restricted to **Places API (New)** and keep it server-side. For a local test, set `GOOGLE_PLACES_API_KEY` in the ignored `apps/api/.dev.vars` file. Do not use an `EXPO_PUBLIC_…` variable for the key.
3. In Cloudflare, open the existing Wayfinder Worker, add `GOOGLE_PLACES_API_KEY` as a **Secret** under Variables and Secrets, and deploy the code from the approved branch. Do not paste the key into chat, source control, or the mobile app. Without the secret, live Google search stays off; OpenStreetMap is unaffected.
4. Before enabling for public users, make your Terms of Use and Privacy Policy accessible from the app and ensure they meet Google’s Places policy. On the deployed Worker, verify that a search returns real data, the source links open, credits appear when a photo is shown, and both endpoint responses have `Cache-Control: private, no-store`.

[Google Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies) · [Field masks and pricing](https://developers.google.com/maps/documentation/places/web-service/choose-fields) · [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
