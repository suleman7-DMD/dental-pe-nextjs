import { createHash } from 'node:crypto'
import { validNode } from '@/lib/maps/catchment'
import { inRoadRegion } from '@/lib/maps/road-scope'
import { center } from '@/lib/opportunities/geography'
import { commuteScreen, RouteGap } from '@/lib/maps/road-network'
import type { RoadScreen } from '@/lib/maps/commute'

export const maxDuration = 30
const recent = new Map<string, Promise<RoadScreen>>()
const headers = { 'Cache-Control': 'private, no-store' }
const reject = (error: string, status = 400) => Response.json({ error }, { status, headers })

// Only public ZIP screens enter the shared cache. An explicit home pin is
// processed in this request, never included in a URL or returned to the client.
export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json') ||
    Number(request.headers.get('content-length')) > 200_000) return reject('Expected a small JSON request.')
  const raw = await request.text()
  if (raw.length > 200_000) return reject('Too many pins.')
  const body = await Promise.resolve().then(() => JSON.parse(raw)).catch(() => null)
  const pin = body?.home
  const custom = pin !== undefined
  const origin = custom ? (body.zip === undefined && Array.isArray(pin) && pin.length === 2 &&
    validNode({lon:pin[0],lat:pin[1]}) && pin) : typeof body?.zip === 'string' && center(body.zip)
  const minutes=custom&&body.minutes!==undefined?body.minutes:60
  if (![30,45,60].includes(minutes))return reject('Choose a supported screening interval.')
  if (!origin || typeof body.avoidTolls !== 'boolean' ||
    !Array.isArray(body.points) || body.points.length < 1 || body.points.length > 5000 ||
    !body.points.every((p: unknown) => Array.isArray(p) && p.length === 2 &&
      Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] > -88.9 && p[0] < -87.4 && p[1] > 41 && p[1] < 42.6))
    return reject('Choose a local home and valid office pins.')
  const key = custom ? '' : createHash('sha256').update(raw).digest('hex')
  try {
    const points = body.points.map(([lon, lat]: number[]) => ({lon, lat}))
    if (custom) {
      if (!inRoadRegion(origin[0], origin[1]))
        return reject('Choose a home within the tracked ZIP boundary.')
      const data=await commuteScreen({lon:origin[0],lat:origin[1]}, points, body.avoidTolls, minutes)
      for(const [i,p] of points.entries())if(!inRoadRegion(p.lon,p.lat))data.pairs[i]=null
      return Response.json(data, {headers})
    }
    if (!recent.has(key)) {
      if (recent.size >= 12) recent.delete(recent.keys().next().value!)
      recent.set(key, commuteScreen({lon: origin[0], lat: origin[1]}, points, body.avoidTolls))
    }
    return Response.json(await recent.get(key), { headers })
  } catch (error) {
    if (!custom) recent.delete(key)
    if (error instanceof RouteGap) return reject(error.message, 422)
    return reject('Drive estimates are unavailable. Try again or remove the home limit.', 503)
  }
}
