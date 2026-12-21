import { describe, expect, it, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { GET as catchment, POST as study } from '@/app/api/catchment/route'
import { GET as commute } from '@/app/api/commute/route'
import { containsPoint, intervals, validContours, validRoadAreas, type DemandDataset, type RoadAreas } from '@/lib/maps/catchment'
import version from '@/lib/explore/market-version.json'
import {bandsFrom,validPairs} from '@/lib/explore/road-check'
import {blockRoads} from '@/lib/maps/block-roads'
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

  it('traces inbound, outbound and two-way areas in one private request and verifies independent routes',async()=>{
    const fetcher=vi.fn()
    vi.stubGlobal('fetch',fetcher)
    const call=(data:unknown)=>study(new Request('http://localhost/api/catchment',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
    }))
    const p={lon:-87.63,lat:41.88}
    const points=[[-87.628039,41.898794],[-87.622919,41.898199],[-87.637291,41.890483]]
    const r=await call({...p,demand:version.demand,points})
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toContain('private, no-store')
    const d=await r.json() as RoadAreas
    expect(validRoadAreas(d)).toBe(true)
    expect(validPairs(d,points.length)).toBe(true)
    expect(validPairs(d,points.length+1)).toBe(false)
    expect(d).not.toHaveProperty('points')
    for(const shapes of [d,d.to,d.both]) {
      expect(shapes.features.map(f=>f.properties.contour)).toEqual(intervals)
      for(const f of shapes.features)expect(containsPoint(f.geometry,p.lon,p.lat)).toBe(true)
    }
    for(const [i,[lon,lat]] of points.entries()) {
      const {morning,evening}=await localCommute(p,{lon,lat},false)
      expect(d.pairs![i]).toEqual([Math.ceil(morning.seconds),Math.ceil(evening.seconds),morning.snapMeters])
      expect(morning.seconds).toBeLessThan(600)
      expect(evening.seconds).toBeGreaterThan(600)
      expect(containsPoint(d.features[1].geometry,lon,lat)).toBe(true)
      expect(containsPoint(d.to.features[1].geometry,lon,lat)).toBe(false)
      expect(containsPoint(d.both.features[1].geometry,lon,lat)).toBe(false)
    }
    const bands=bandsFrom(d.blocks,version.blocks)!
    expect(bands).toHaveLength(version.blocks)
    expect(bandsFrom(d.blocks,10)).toBeUndefined()
    expect(await blockRoads('mismatched')).toBeUndefined()
    const data=JSON.parse(readFileSync('public/data/catchments/demand.json','utf8')) as DemandDataset
    const sum=data.anchors.reduce((s,[,,j,n],i)=>{
      const tract=data.tracts[j]
      return s+(n&&(bands[i]>>4)<=2?n*tract.population!/tract.blockPopulation:0)
    },0)
    expect(Math.round(sum)).toBe(157772)
    for(const invalid of [{},null,{...p,points:[[0,0]]},{...p,points:'text'},{...p,points:Array(5001).fill(points[0])}])
      expect((await call(invalid)).status).toBe(400)
    expect(fetcher).not.toHaveBeenCalled()
  },20000)

  it('rejects unusable locations without inventing a route', async () => {
    const pt = {lon:-87.625,lat:41.882}
    await expect(localCommute(pt,pt,false)).rejects.toThrow(/same road/)
    const r = await catchment(new Request('http://localhost/api/catchment?lat=42.05&lon=-87.52'))
    expect(r.status).toEqual(422)
  },10000)
})
