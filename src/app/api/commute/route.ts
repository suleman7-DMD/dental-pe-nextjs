import { localCommute, RouteGap } from '@/lib/maps/road-network'
import { inRoadRegion } from '@/lib/maps/road-scope'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { containsPoint, validNode, type Area } from '@/lib/maps/catchment'
import { nextWeekday, type CommuteLeg } from '@/lib/maps/commute'

export const maxDuration = 30
let scope: Promise<Area> | undefined
function getScope() {
  scope ??= readFile(join(process.cwd(), 'public/data/land-use/scope.geojson'), 'utf8')
    .then(raw => JSON.parse(raw).features[0].geometry as Area).catch(e => { scope = undefined; throw e })
  return scope
}
// Keep existing GET clients working. The interactive planner sends pins in
// a request body so that a precise home location never appears in its URL.
export function GET(request: Request) {
  return routePins(new URL(request.url).searchParams)
}

export async function POST(request: Request) {
  const body = await request.text()
  if (body.length > 512) return Response.json({error:'Invalid pins.'}, {status:400})
  return routePins(new URLSearchParams(body),true)
}

async function routePins(p: URLSearchParams,local=false) {
  const point = (prefix: string) => ({ lon: p.has(`${prefix}Lon`) ? Number(p.get(`${prefix}Lon`)) : NaN, lat: p.has(`${prefix}Lat`) ? Number(p.get(`${prefix}Lat`)) : NaN })
  const home = point('home'), work = point('work'), weekday = Number(p.get('weekday') ?? 2)
  if (!validNode(home) || !validNode(work) || !Number.isInteger(weekday) || weekday < 1 || weekday > 5)
    return Response.json({ error: 'Choose two Chicagoland pins and a weekday.' }, { status: 400 })
  try {
    if(local && p.get('provider')!=='mapbox') {
      if(!inRoadRegion(home.lon,home.lat)||!inRoadRegion(work.lon,work.lat))
        return Response.json({error:'Choose both pins within the tracked region.'},{status:400})
    } else {
      const boundary = await getScope()
      if (!containsPoint(boundary, home.lon, home.lat) || !containsPoint(boundary, work.lon, work.lat))
        return Response.json({ error: 'Both pins must be inside the tracked ZIP boundary shown on the map.' }, { status: 400 })
    }
    const date = nextWeekday(weekday), avoidTolls = p.get('avoidTolls') === 'true'
    if (p.get('provider') !== 'mapbox') {
      const paths = await localCommute(home, work, avoidTolls)
      return Response.json({ ...paths, date, avoidTolls, timezone:'America/Chicago', fetchedAt:new Date().toISOString() },
        {headers:{'Cache-Control':'private, no-store'}})
    }

    // Explicit opt-in retained for older clients using the Mapbox SDK.
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
    if (!token) return Response.json({error:'Traffic-aware routing is not configured.'}, {status:503})
    async function route(from: typeof home, to: typeof home, time: string): Promise<CommuteLeg> {
      const query = new URLSearchParams({ access_token: token!, geometries: 'geojson', overview: 'full', steps: 'false',
        depart_at: `${date}T${time}`, alternatives: 'false', radiuses: '500;500' })
      if (avoidTolls) query.set('exclude', 'toll')
      const response = await fetch(`https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${from.lon.toFixed(5)},${from.lat.toFixed(5)};${to.lon.toFixed(5)},${to.lat.toFixed(5)}?${query}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
      if (!response.ok) throw new Error('Traffic-aware routing is temporarily unavailable. Please retry.')
      const data = await response.json(), r = data.routes?.[0]
      if (data.code !== 'Ok' || !r || !Number.isFinite(r.duration) || !Number.isFinite(r.distance) || r.geometry?.type !== 'LineString')
        throw new Error('No drivable route at these pins. Move them closer to a public road.')
      return { seconds: r.duration, meters: r.distance, geometry: r.geometry,
        roads: (r.legs ?? []).map((l: { summary?: string }) => l.summary).filter(Boolean).join(' · '),
        snapMeters: Math.max(0, ...(data.waypoints ?? []).map((w: { distance?: number }) => w.distance ?? 0)) }
    }
    const [morning, evening] = await Promise.all([route(home, work, '06:45'), route(work, home, '16:00')])
    return Response.json({ date, timezone: 'America/Chicago', morning, evening, avoidTolls, fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    if (e instanceof RouteGap) return Response.json({error:e.message}, {status:422})
    const message = e instanceof Error && !e.message.includes('http') && (e.message.startsWith('No drivable') || e.message.startsWith('Traffic-aware'))
      ? e.message : 'Commute estimates are unavailable right now. Please retry.'
    return Response.json({ error: message }, { status: 503 })
  }
}
