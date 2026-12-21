import { blockRoads } from '@/lib/maps/block-roads'
import { localCatchment, studyCatchment, RouteGap } from '@/lib/maps/road-network'
import { validContours, validNode, validRoadAreas } from '@/lib/maps/catchment'

export const maxDuration = 30
// Fixed routing profile and two contours: no client-controlled upstream URL or token.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const lat = params.has('lat') ? Number(params.get('lat')) : NaN
  const lon = params.has('lon') ? Number(params.get('lon')) : NaN
  if (!validNode({ lat, lon })) return Response.json({ error: 'Choose a node within the Chicagoland research region.' }, { status: 400 })
  if (params.get('provider') !== 'mapbox') {
    try {
      const area = await localCatchment({lat,lon})
      if (!validContours(area)) throw new Error('Invalid driving areas')
      return Response.json(area, {headers:{'Cache-Control':'private, max-age=3600'}})
    } catch (e) {
      if (e instanceof RouteGap) return Response.json({error:e.message}, {status:422})
      return Response.json({error:'Road data unavailable. Please retry.'}, {status:503})
    }
  }
  // Only for legacy Mapbox SDK clients. MapLibre uses the local road network.
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  if (!token) return Response.json({ error: 'Drive-time routing is not configured.' }, { status: 503 })
  const query = new URLSearchParams({ contours_minutes: '10,15', polygons: 'true', denoise: '1', generalize: '30', access_token: token })
  try {
    const response = await fetch(`https://api.mapbox.com/isochrone/v1/mapbox/driving/${lon.toFixed(5)},${lat.toFixed(5)}?${query}`, {
      next: { revalidate: 86400 }, signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) return Response.json({ error: response.status === 429 ? 'Routing is busy. Please try again shortly.' : 'Drive-time routing is temporarily unavailable. Please retry.' }, { status: 503 })
    const data: unknown = await response.json()
    if (!validContours(data)) return Response.json({ error: 'No usable driving area here. Move the node onto a nearby road.' }, { status: 422 })
    return Response.json({ type: 'FeatureCollection', features: data.features.filter(f => [10, 15].includes(f.properties.contour)), generatedAt: new Date().toISOString() }, {
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
    })
  } catch {
    return Response.json({ error: 'Drive-time routing timed out. Please retry.' }, { status: 503 })
  }
}

/** Exact private research pins stay out of access logs and URL history.
 * All intervals share one directed search each way. */
export async function POST(request:Request) {
  const headers={'Cache-Control':'private, no-store'}
  const reject=(error:string,status=400)=>Response.json({error},{status,headers})
  if(!request.headers.get('content-type')?.startsWith('application/json') ||
    Number(request.headers.get('content-length'))>200000)return reject('Expected a local map point.')
  const raw=await request.text()
  if(raw.length>200000)return reject('Expected a local map point.')
  const point=await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null)
  if(!point || !validNode(point))return reject('Choose a point within the Chicagoland road network.')
  const pins=point.points
  if(pins!==undefined&&(!Array.isArray(pins)||pins.length>5000||!pins.every((p:unknown)=>
    Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>-89.5&&p[0]<-87.2&&p[1]>40.6&&p[1]<42.8)))
    return reject('Invalid office pins.')
  try {
    const offices=pins?.map(([lon,lat]:number[])=>({lon,lat}))
    const area=await studyCatchment({lat:point.lat,lon:point.lon},offices,await blockRoads(point.demand))
    if(!validRoadAreas(area))throw Error('Invalid road contours')
    return Response.json(area,{headers})
  } catch(e) {
    return e instanceof RouteGap?reject(e.message,422):reject('Road data unavailable. Please retry.',503)
  }
}
