import { ApiError, ItineraryItem } from '@trip/shared'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { page } from './group-page'

const key = z.string().regex(/^[a-f0-9]{64}$/)
const id = ItineraryItem.shape.id
const revision = z.number().int().positive()
const document = z
  .object({
    itinerary: z.string().min(1).max(20000),
    checks: z
      .array(
        z
          .object({
            id,
            kind: z.enum(['visit', 'task']),
            title: z.string().min(1).max(200),
            done: z.boolean(),
          })
          .strict()
      )
      .max(250),
  })
  .strict()
  .refine((d) => new Set(d.checks.map((t) => t.id)).size === d.checks.length)
const state = z.object({
  role: z.enum(['owner', 'collaborator', 'viewer']),
  revision,
  document,
  expires: z.string().datetime({ offset: true }),
})
const empty = z.object({}).strict()
const schemas = {
  create: z.object({ viewer: key, collaborator: key, document }).strict(),
  update: z.object({ document, revision }).strict(),
  read: empty,
  revoke: empty,
  toggle: z.object({ item: id, done: z.boolean(), revision }).strict(),
}
const issue = (code: string, message: string) => ApiError.parse({ error: { code, message } })
export const groups = new Hono<{ Bindings: Env }>()
groups.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Robots-Tag', 'noindex, nofollow')
  await next()
})
groups.get('/', (c) => {
  const nonce = crypto.randomUUID()
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'nonce-" +
      nonce +
      "'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  )
  return c.html(page(nonce))
})
groups.use(
  '*',
  bodyLimit({ maxSize: 80000, onError: (c) => c.json(issue('LIMIT', 'Shorten the shared itinerary.'), 413) })
)
groups.post('/:action/:id', async (c) => {
  const action = z.enum(['create', 'update', 'read', 'toggle', 'revoke']).safeParse(c.req.param('action'))
  const credential = key.safeParse(c.req.header('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1])
  const gid = id.safeParse(c.req.param('id'))
  if (!credential.success) return c.json(issue('DENIED', 'Invalid link.'), 403)
  if (!action.success || !gid.success) return c.json(issue('INVALID', 'Invalid request.'), 400)
  const args = schemas[action.data].safeParse(await c.req.json().catch(() => null))
  if (!args.success) return c.json(issue('INVALID', 'Check the itinerary and checklist length.'), 400)
  let stage = 'configuration'
  try {
    if (!c.env.WAYFINDER_GROUP_KEY || !c.env.SUPABASE_KEY) throw Error()
    stage = 'request'
    const res = await fetch(c.env.SUPABASE_URL + '/rest/v1/rpc/wayfinder_group', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(8500),
      headers: { apikey: c.env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gate: c.env.WAYFINDER_GROUP_KEY,
        action: action.data,
        gid: gid.data,
        credential: credential.data,
        args: args.data,
      }),
    })
    if (!res.ok) {
      const detail = z
        .object({ code: z.string().regex(/^[A-Z0-9]{4,10}$/) })
        .safeParse(await res.json().catch(() => null))
      stage = 'database-' + res.status + (detail.success ? '-' + detail.data.code : '')
      throw Error()
    }
    stage = 'response'
    const reply: unknown = await res.json()
    const problem = z.object({ error: z.enum(['conflict', 'denied', 'missing']) }).safeParse(reply)
    if (problem.success) {
      if (problem.data.error === 'conflict')
        return c.json(issue('CONFLICT', 'Progress changed. Refresh and retry.'), 409)
      if (problem.data.error === 'denied')
        return c.json(issue('DENIED', 'This link does not allow that action.'), 403)
      return c.json(issue('MISSING', 'This link expired or was revoked.'), 404)
    }
    if (action.data === 'revoke') return c.json(z.object({ revoked: z.literal(true) }).parse(reply))
    const data=state.parse(reply);
    if(data.role==='viewer')return c.json({...data,document:{itinerary:data.document.itinerary,checks:[]}});
    return c.json(data)
  } catch {
    c.header('X-Group-Status', stage)
    return c.json(issue('UNAVAILABLE', 'Group sharing is temporarily unavailable.'), 503)
  }
})
