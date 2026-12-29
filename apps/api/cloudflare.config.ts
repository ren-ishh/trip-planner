import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig(({ mode }) => ({
  worker: {
    name: 'api',
    compatibilityDate: '2026-10-06',
    entrypoint,
    env: {
      // Declare bindings here with `import { bindings, defineConfig } from 'cf/config'`.
      // No options are needed for local development:
      // MY_KV: bindings.kv(),
      // MY_DB: bindings.d1(),
      // MY_BUCKET: bindings.r2(),
      PLACES_PROVIDER: bindings.text('osm'),
      GEOAPIFY_KEY: bindings.secret(),
      // Google Places is optional and must only be enabled with a configured key.
      GOOGLE_PLACES_API_KEY: mode === 'google' ? bindings.secret() : undefined,
      WAYFINDER_GROUP_KEY: bindings.secret(),
      SUPABASE_KEY: bindings.secret(),
      SUPABASE_URL: bindings.text('https://pplkhpkhlixeddrshnpz.supabase.co'),
    }
  }
}))
