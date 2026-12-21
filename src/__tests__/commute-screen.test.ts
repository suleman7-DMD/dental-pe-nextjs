import { describe, expect, it } from 'vitest'
import { POST } from '@/app/api/commute-screen/route'
import { center } from '@/lib/opportunities/geography'
import { commuteScreen, localCommute } from '@/lib/maps/road-network'

describe('two-direction ZIP commute', () => {
  it('agrees with individual routes, respects tolls and keeps disconnected roads unknown', async () => {
    const home = {lon: -87.65, lat: 41.88}
    const targets = [{lon: -88.01111, lat: 41.59807}, {lon: -87.625, lat: 41.882}, {lon: -87.68, lat: 41.96}]
    for (const tolls of [false, true]) {
      const {pairs} = await commuteScreen(home, [...targets, home, {lon: -87.52, lat: 42.05}], tolls)
      for (const [i, target] of targets.entries()) {
        const {morning, evening} = await localCommute(home, target, tolls)
        const cap = (s: number) => s > 3600 ? null : Math.ceil(s)
        expect(pairs[i]).toEqual([cap(morning.seconds), cap(evening.seconds), morning.snapMeters])
      }
      expect(pairs.slice(0, 3).some(p => p && p[0] !== p[1])).toBe(true)
      expect(pairs[3]?.slice(0, 2)).toEqual([0, 0])
      expect(pairs[4]).toBeNull()
    }
  }, 30000)

  it('uses the public reference point, checks bounds and supports partial routes', async () => {
    const call = (body: unknown) => POST(new Request('http://localhost/api/commute-screen', {
      method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(body),
    }))
    const valid = {zip:'60540', avoidTolls:false, points:[center('60540'), [-87.67, 42.05]]}
    const response = await call(valid)
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toContain('no-store')
    const data = await response.json()
    expect(data.pairs).toHaveLength(2)
    expect(data.pairs[0][0]).toBe(0)
    const custom = {home:[-87.65,41.88],avoidTolls:true,points:[[-87.625,41.882],[-87.68,41.96]]}
    const personal = await call(custom)
    expect(personal.status).toBe(200)
    expect(personal.headers.get('Cache-Control')).toContain('private, no-store')
    const result = await personal.json()
    expect(result).not.toHaveProperty('home')
    for(const [i,[lon,lat]] of custom.points.entries()) {
      const {morning,evening}=await localCommute({lon:custom.home[0],lat:custom.home[1]},{lon,lat},true)
      expect(result.pairs[i]).toEqual([Math.ceil(morning.seconds),Math.ceil(evening.seconds),morning.snapMeters])
    }
    expect((await call({...custom,zip:'60540'})).status).toBe(400)
    for(const home of [[-87.65,40.1],[-88.79,41.16],['-87.65',41.88],[-87.65],null]) {
      expect((await call({...custom,home})).status).toBe(400)
    }
    expect((await call({...valid, zip:'90210'})).status).toBe(400)
    expect((await call({...valid, points:[[0,12]]})).status).toBe(400)
    expect((await call({...valid, points:'x'})).status).toBe(400)
    expect((await call({...valid, points:Array(5001).fill([-87.6, 41.90])})).status).toBe(400)
  }, 15000)
})
