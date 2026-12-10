import { ApiError } from '@trip/shared'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'

export const PlaceSearchQuery = z.object({
  q: z.string().trim().min(1),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
})

export const PlaceTopQuery = z.object({
  city: z.string().trim().min(1),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
})

export const errorBody = (code: string, message: string) =>
  ApiError.parse({ error: { code, message } })

const app = new Hono()

app.use('*', cors({ origin: '*', allowMethods: ['GET', 'OPTIONS'] }))

app.onError((_error, c) => c.json(errorBody('INTERNAL_ERROR', 'Internal server error'), 500))
app.notFound((c) => c.json(errorBody('NOT_FOUND', 'Route not found'), 404))

app.get('/health', (c) => c.json({ ok: true as const }))

export default app
