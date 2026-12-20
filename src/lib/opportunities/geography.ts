import type { Market } from '../directory/markets'
import geo from './places.json'
import extra from './shoreline.json'

interface Place {
  land: number
  ruralPct: number
  anchor: number[]
  communities?: string[]
  circle?: { population: number; margin: number; byZip: Record<string, number> }
}

export const places: Record<string, Place> = geo
// Population around the same fixed anchor. Additional circles handle
// water removed from Census tract boundaries (Lake Michigan and rivers).
const waterCrossings: Record<string, Place['circle']> = extra
export function populationCircle(zip: string) {
  return places[zip]?.circle ?? waterCrossings[zip]
}
export const radiusMiles = 4
export function circleShape(zip: string,miles=radiusMiles): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const point = center(zip)
  const features: GeoJSON.Feature<GeoJSON.Polygon>[] = []
  if (point) {
    const ring = Array.from({length:96},(_,i)=>{
      const theta = 2*Math.PI*i/96
      return [point[0]+miles*Math.cos(theta)/51.47, point[1]+miles*Math.sin(theta)/69.05]
    })
    ring.push(ring[0])
    features.push({type:'Feature',geometry:{type:'Polygon',coordinates:[ring]}, properties:{zip}})
  }
  return {type:'FeatureCollection',features}
}
// Equirectangular miles near Chicago. Keep in sync with build-place-context.py.
export function distanceMiles(from: number[], to: number[]) {
  return Math.hypot((from[0] - to[0]) * 51.47, (from[1] - to[1]) * 69.05)
}

export function areaName({ zip, city }: Pick<Market, 'zip' | 'city'>) {
  return (city === 'Chicago' && places[zip]?.communities?.join(' / ')) || city || zip
}

export function center(zip: string): [number, number] | undefined {
  const point = Object.hasOwn(places, zip) && places[zip]?.anchor
  if (point) return [point[0], point[1]]
}

export function populationDensity(market: Market) {
  const land = places[market.zip]?.land
  return market.population && land ? Math.round(market.population / land) : undefined
}
