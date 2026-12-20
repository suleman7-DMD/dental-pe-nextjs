import { describe, expect, it, vi, afterEach } from 'vitest'
import { GET as catchment } from '@/app/api/catchment/route'
import { GET as commute } from '@/app/api/commute/route'
import { containsPoint, validContours } from '@/lib/maps/catchment'
import { localCommute } from '@/lib/maps/road-network'

describe('local Chicagoland road file', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('finds different connected trips and accounts for tolls without sending pins to a vendor', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch',fetcher)
    const path = 'http://localhost/api/commute?homeLon=-87.65&homeLat=41.88&workLon=-88.01111&workLat=41.59807&weekday=2'
    const result = await commute(new Request(path))
    const a = await result.json()
    expect(a.source).toBe('osm')
    expect(result.headers.get('Cache-Control')).toMatch(/no-store/)
    expect(a.morning.seconds).toBeGreaterThan(1200)
    expect(a.morning.seconds).toBeLessThan(5400)
    expect(a.morning.meters).toBeGreaterThan(40000)
    expect(a.morning.geometry.coordinates.length).toBeGreaterThan(100)
    expect(a.morning.geometry.coordinates[0]).toEqual(a.evening.geometry.coordinates.at(-1))
    expect(a.morning.geometry.coordinates.at(-1)).toEqual(a.evening.geometry.coordinates[0])
    expect(a.morning.geometry.coordinates).not.toEqual(a.evening.geometry.coordinates.reverse())
    const avoided = await (await commute(new Request(path + '&avoidTolls=true'))).json()
    expect(avoided.morning.seconds).toBeGreaterThan(a.morning.seconds)
    expect(fetcher).not.toHaveBeenCalled()
  }, 20000)

  it('returns real drive areas from the Loop, avoiding Lake Michigan', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch',fetcher)
    const r = await catchment(new Request('http://localhost/api/catchment?lat=41.882&lon=-87.625'))
    const data = await r.json()
    expect(data.source).toBe('osm')
    expect(validContours(data)).toBe(true)
    for (const f of data.features) {
      expect(containsPoint(f.geometry,-87.625,41.882)).toBe(true)
      expect(containsPoint(f.geometry,-87.59,41.882)).toBe(false)
    }
    expect(fetcher).not.toHaveBeenCalled()
  },10000)

  it('rejects unusable locations without inventing a route', async () => {
    const pt = {lon:-87.625,lat:41.882}
    await expect(localCommute(pt,pt,false)).rejects.toThrow(/same road/)
    const r = await catchment(new Request('http://localhost/api/catchment?lat=42.05&lon=-87.52'))
    expect(r.status).toEqual(422)
  },10000)
})
