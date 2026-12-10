# API contract (schemas in packages/shared are the source of truth)
Base URL dev: http://10.0.2.2:5173 (emulator)
GET /health                         -> { ok: true }
GET /places/search?q=&lat=&lng=     -> PlacesResponse
GET /places/top?city=&lat=&lng=     -> PlacesResponse
GET /places/photo?ref=&w=           -> image bytes (thumbnail-first, cached)
Errors: ApiError. Any contract change = separate PR labelled `contract`.
