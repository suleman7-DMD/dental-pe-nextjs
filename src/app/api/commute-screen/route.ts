import { createHash } from 'node:crypto'
import { center } from '@/lib/opportunities/geography'
import { commuteScreen, RouteGap } from '@/lib/maps/road-network'
import type { RoadScreen } from '@/lib/maps/commute'

export const maxDuration = 30
const recent = new Map<string, Promise<RoadScreen>>()
const headers = { 'Cache-Control': 'private, no-store' }
const reject = (error: string, status = 400) => Response.json({ error }, { status, headers })

// Read-only model. No coordinates for a person's home are accepted. Destinations
// are the public directory pins in directory order, independent of preferences.
export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json') ||
    Number(request.headers.get('content-length')) > 200_000) return reject('Expected a small JSON request.')
  const raw = await request.text()
  if (raw.length > 200_000) return reject('Too many pins.')
  const body = await Promise.resolve().then(() => JSON.parse(raw)).catch(() => null)
  const origin = typeof body?.zip === 'string' && center(body.zip)
  if (!origin || typeof body.avoidTolls !== 'boolean' ||
    !Array.isArray(body.points) || body.points.length < 1 || body.points.length > 5000 ||
    !body.points.every((p: unknown) => Array.isArray(p) && p.length === 2 &&
      Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] > -88.9 && p[0] < -87.4 && p[1] > 41 && p[1] < 42.6))
    return reject('Choose a local home ZIP and valid office pins.')
  const key = createHash('sha256').update(raw).digest('hex')
  try {
    if (!recent.has(key)) {
      if (recent.size >= 12) recent.delete(recent.keys().next().value!)
      const points = body.points.map(([lon, lat]: number[]) => ({lon, lat}))
      recent.set(key, commuteScreen({lon: origin[0], lat: origin[1]}, points, body.avoidTolls))
    }
    return Response.json(await recent.get(key), { headers })
  } catch (error) {
    recent.delete(key)
    if (error instanceof RouteGap) return reject(error.message, 422)
    return reject('Drive estimates are unavailable. Try again or remove the home limit.', 503)
  }
}
