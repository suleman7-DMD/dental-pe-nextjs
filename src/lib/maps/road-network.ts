/**
 * Local, screening-only travel estimates. The file is an independent ODbL
 * road database (see data/routing). No office or user data is stored in it.
 * Directed edges are the search states so a forbidden turn stays forbidden
 * even when the same intersection is reachable from another approach.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { contours } from 'd3-contour'
import metadata from '../../../data/routing/chicago.bin.json'
import { SCREEN_MINUTES, type RoadPair, type RoadScreen, type CommuteLeg, type CommutePoint } from './commute'
import type { CatchmentGeometry, Contour } from './catchment'

export class RouteGap extends Error {}
const INF = 0xffffffff
const BASE = 2 ** 24
const X = 82_840, Y = 111_130 // metres per degree near Chicago
const SCALE = 1e6

function decode(data: Buffer) {
  if (data.subarray(0,8).toString() !== 'CHIROAD1') throw new Error('Unknown road data version')
  const n = data.readUInt32LE(8), edges = data.readUInt32LE(12), turns = data.readUInt32LE(16)
  if (edges >= BASE || n !== metadata.vertices || edges !== metadata.directedEdges || turns !== metadata.restrictedTurns)
    throw new Error('Road graph mismatch')
  const offset = data.byteOffset
  let pos = offset + 24
  const x = new Int32Array(data.buffer, pos, n); pos += n * 4
  const y = new Int32Array(data.buffer, pos, n); pos += n * 4
  const start = new Uint32Array(data.buffer, pos, n + 1); pos += 4 * (n + 1)
  const end = new Uint32Array(data.buffer, pos, edges); pos += edges * 4
  const banned = new Set<number>()
  for (let t = 0; t < turns; t++, pos += 8)
    banned.add(data.readUInt32LE(pos - offset) * BASE + data.readUInt32LE(pos - offset + 4))
  const metres = new Uint16Array(data.buffer, pos, edges); pos += edges * 2
  const duration = new Uint16Array(data.buffer, pos, edges); pos += edges * 2
  const stop = new Uint8Array(data.buffer, pos, n); pos += n
  const snap = new Uint8Array(data.buffer, pos, n); pos += n
  const flags = new Uint8Array(data.buffer, pos, edges); pos += edges
  if (pos !== offset + data.length || start[n] !== edges) throw new Error('Incomplete road data')
  return {n, edges, x, y, start, end, banned, metres, duration, stop, snap, flags}
}
type Graph = ReturnType<typeof decode>
let cached: Promise<Graph> | undefined
async function graph() {
  cached ??= readFile(join(process.cwd(), 'data/routing/chicago.bin.gz')).then(file => {
    if (createHash('sha256').update(file).digest('hex') !== metadata.sha256) throw new Error('Road bundle mismatch')
    return decode(gunzipSync(file, {maxOutputLength:135_000_000}))
  }).catch(e => { cached = undefined; throw e })
  return cached
}

function near(g: Graph, p: CommutePoint) {
  const x = Math.round(p.lon * SCALE), y = Math.round(p.lat * SCALE)
  let id = -1, min = Infinity, distance = Infinity
  for (let i = 0; i < g.n; i++) {
    if (!g.snap[i] || Math.abs(g.y[i] - y) > 4550 || Math.abs(g.x[i] - x) > 6200) continue
    const d = Math.hypot((g.x[i] - x) * X / SCALE, (g.y[i] - y) * Y / SCALE)
    const score = d + (g.snap[i] === 1 ? 65 : 0)
    if (score < min && d <= 500) { id = i; min = score; distance = d }
  }
  if (id < 0) throw new RouteGap('No accessible street within 500 m. Move the pin closer to a road.')
  return {id, distance}
}

class Frontier {
  private q: number[] = []
  push(priority: number, edge: number) {
    const q = this.q, key = priority * BASE + edge
    let i = q.length
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (q[parent] <= key) break
      q[i] = q[parent]
      i = parent
    }
    q[i] = key
  }
  next() {
    const q = this.q
    if (!q.length) return -1
    const first = q[0], last = q.pop()!
    if (q.length) {
      let i = 0
      while (2 * i + 1 < q.length) {
        let j = 2 * i + 1
        if (j+1 < q.length && q[j+1] < q[j]) j++
        if (q[j] >= last) break
        q[i] = q[j]
        i = j
      }
      q[i] = last
    }
    return first % BASE
  }
}

function turn(g: Graph, a: number, via: number, b: number) {
  if (a === b) return 230
  if (g.start[via+1] - g.start[via] < 2) return 0
  const ax = (g.x[via] - g.x[a]) * .746, ay = g.y[via] - g.y[a]
  const bx = (g.x[b] - g.x[via]) * .746, by = g.y[b] - g.y[via]
  const dot = ax*bx + ay*by, cross = ax*by - ay*bx
  if (dot > Math.abs(cross)) return 0
  return cross > 0 ? 70 : 35
}

function search(g: Graph, origin: number, dest: number, avoidTolls: boolean,
    visit?: (a: number, b: number, depart: number, arrive: number, flags: number) => void) {
  const limit = dest < 0 ? 9000 : 144000
  const time = new Uint32Array(g.edges).fill(INF)
  const prev = new Int32Array(g.edges)
  const done = new Uint8Array(g.edges)
  const frontier = new Frontier()
  // A conservative lower bound in deciseconds on this Illinois graph.
  function estimate(id: number) {
    if (dest < 0) return 0
    const dx = (g.x[dest]-g.x[id]) * .081, dy = (g.y[dest]-g.y[id]) * .110
    return Math.floor(Math.sqrt(dx*dx+dy*dy) / 2.85)
  }
  function relax(a: number, via: number, before: number, arrived: number) {
    const begin = g.start[via], end = g.start[via+1]
    for (let e = begin; e < end; e++) {
      if (done[e] || (avoidTolls && (g.flags[e] & 1))) continue
      if (before >= 0 && g.banned.has(before * BASE + e)) continue
      const next = g.end[e]
      if (next === a && end - begin > 1) continue
      const delta = before < 0 ? 0 : 10 * g.stop[via] + turn(g, a, via, next)
      const nextTime = arrived + delta + g.duration[e]
      if (nextTime > limit || nextTime >= time[e]) continue
      time[e] = nextTime
      prev[e] = before
      frontier.push(nextTime + estimate(next), e)
    }
  }
  relax(-1, origin, -1, 0)
  for (let e = frontier.next(); e >= 0; e = frontier.next()) {
    if (done[e]) continue
    done[e] = 1
    const v = g.end[e]
    const u = prev[e] < 0 ? origin : g.end[prev[e]]
    if (v === dest) {
      const positions = []
      let distance = 0
      for (let i = e; i >= 0; i = prev[i]) {
        const id = g.end[i]
        positions.push([g.x[id]/SCALE, g.y[id]/SCALE])
        distance += g.metres[i]
      }
      positions.push([g.x[origin]/SCALE,g.y[origin]/SCALE])
      return {seconds: time[e]/10, meters:distance,
        geometry:{type:'LineString' as const,coordinates:positions.reverse()}}
    }
    visit?.(u, v, time[e]-g.duration[e], time[e], g.flags[e])
    relax(u, v, e, time[e])
  }
  return null
}

export async function localCommute(home: CommutePoint, work: CommutePoint, avoidTolls: boolean) {
  const g = await graph()
  const a = near(g,home), b = near(g,work)
  if (a.id === b.id) throw new RouteGap('The pins meet at the same road junction. Move them farther apart.')
  function leg(from: number, to: number): CommuteLeg {
    const path = search(g,from,to,avoidTolls)
    if (!path) throw new RouteGap('No connected route here. Move the pins closer to public streets or allow tolls.')
    return {...path, roads:'', snapMeters:Math.round(Math.max(a.distance,b.distance))}
  }
  return {morning:leg(a.id,b.id), evening:leg(b.id,a.id), source:'osm' as const, roadDate:metadata.dataAsOf}
}

/**
 * Network isochrones. Sample reachable street segments on a ~160 m grid.
 * Interpolation is local and bounded. Expressways contribute travel time,
 * only accessible streets contribute destinations, and unreachable gaps stay empty.
 */
export async function localCatchment(p: CommutePoint): Promise<CatchmentGeometry> {
  const g = await graph()
  const origin = near(g,p)
  const cell = 160, side = 320, mid = side / 2
  const grid = new Array<number>(side*side).fill(-2000)
  const lon = g.x[origin.id] / SCALE, lat = g.y[origin.id] / SCALE
  function mark(x: number,y: number,seconds: number) {
    const ix = Math.round(x), iy = Math.round(y)
    for (let j = iy-2; j <= iy+2; j++) for (let i = ix-2; i <= ix+2; i++) {
      const d2 = (i-x)**2 + (j-y)**2
      if (d2 > 4 || j <= 0 || i <= 0 || i >= side-1 || j >= side-1) continue
      const score = -seconds - Math.sqrt(d2) * cell / 5.6
      const pos = j*side+i
      if (grid[pos] < score) grid[pos] = score
    }
  }
  mark(mid,mid,0)
  search(g,origin.id,-1,false,(u,v,depart,arrive,flags) => {
    if (flags & 2) return
    const dx = (g.x[v]-g.x[u])*X / (SCALE*cell), dy = (g.y[v]-g.y[u])*Y / (SCALE*cell)
    const x = (g.x[u]-g.x[origin.id])*X / (SCALE*cell) + mid
    const y = (g.y[u]-g.y[origin.id])*Y / (SCALE*cell) + mid
    const count = Math.max(1, Math.ceil(Math.sqrt(dx*dx + dy*dy)))
    for (let k = 0; k <= count; k++) mark(x+dx*k/count,y+dy*k/count,(depart+(arrive-depart)*k/count)/10)
  })
  const generator = contours().size([side,side])
  const features: Contour[] = [10,15].map(minutes => {
    const poly = generator.contour(grid, -minutes * 60)
    const coordinates = poly.coordinates.map(polygon => polygon.map(ring => ring.map(([x,y]) => [
      +(lon + (x-.5-mid)*cell/X).toFixed(6), +(lat + (y-.5-mid)*cell/Y).toFixed(6),
    ])))
    if (!coordinates.length) throw new RouteGap('Unable to trace a driving area here.')
    return {type:'Feature',properties:{contour:minutes},geometry:{type:'MultiPolygon',coordinates}}
  })
  return { type:'FeatureCollection', features, generatedAt:new Date().toISOString(), source:'osm',
    roadDate:metadata.dataAsOf, snapMeters:Math.round(origin.distance) }
}

// Two bounded one-to-many searches for a ZIP reference point. Search states
// are still edges. A reverse walk charges the ORIGINAL turn and stop cost.
// Never route from scratch for each practice, or assume a symmetric drive.
type RoadIndex = {
  first: Int32Array
  from: Uint32Array
  previous: Int32Array
  cells: Map<number, number[]>
}
let roadIndex: RoadIndex | undefined
const gridSize = 10_000 // .01°, larger than a 500 m snap in both axes
const gridKey = (x: number, y: number) => x * 32768 + y

function buildRoadIndex(g: Graph): RoadIndex {
  if (roadIndex) return roadIndex
  const first = new Int32Array(g.n).fill(-1)
  const from = new Uint32Array(g.edges)
  const previous = new Int32Array(g.edges)
  const cells = new Map<number, number[]>()
  for (let v = 0; v < g.n; v++) {
    for (let e = g.start[v]; e < g.start[v + 1]; e++) {
      const u = g.end[e]
      from[e] = v
      previous[e] = first[u]
      first[u] = e
    }
    if (!g.snap[v]) continue
    const key = gridKey(Math.floor(g.x[v] / gridSize), Math.floor(g.y[v] / gridSize))
    const cell = cells.get(key)
    if (cell) cell.push(v)
    else cells.set(key, [v])
  }
  roadIndex = {first, from, previous, cells}
  return roadIndex
}

function snap(g: Graph, index: RoadIndex, point: CommutePoint) {
  const x = Math.round(point.lon * SCALE), y = Math.round(point.lat * SCALE)
  const col = Math.floor(x / gridSize), row = Math.floor(y / gridSize)
  let id = -1, min = Infinity, distance = Infinity
  for (let i = col - 1; i <= col + 1; i++) for (let j = row - 1; j <= row + 1; j++) {
    const cell = index.cells.get(gridKey(i, j))
    if (!cell) continue
    for (const v of cell) {
      const d = Math.hypot((g.x[v] - x) * X / SCALE, (g.y[v] - y) * Y / SCALE)
      const score = d + (g.snap[v] === 1 ? 65 : 0)
      if (d <= 500 && (score < min || (score === min && v < id))) {
        id = v
        min = score
        distance = d
      }
    }
  }
  return id < 0 ? null : {id, distance}
}

function screen(g: Graph, index: RoadIndex, origin: number, avoidTolls: boolean, reverse: boolean) {
  const {first, from, previous} = index
  // All edge costs are nonnegative integer deciseconds. A bounded array of
  // queues avoids a heap operation for every street in the Chicago region.
  const limit = SCREEN_MINUTES * 600
  const queues: number[][] = Array.from({length: limit + 1}, () => [])
  const best = new Uint32Array(g.n).fill(INF)
  const time = new Uint32Array(g.edges).fill(INF)
  function relax(via: number, before: number, arrived: number) {
    const begin = g.start[via], end = g.start[via + 1]
    const other = before < 0 ? -1 : reverse ? g.end[before] : from[before]
    const stopped = arrived + (before < 0 ? 0 : 10 * g.stop[via])
    for (let e = reverse ? first[via] : begin; reverse ? e >= 0 : e < end; e = reverse ? previous[e] : e + 1) {
      if (time[e] <= stopped || (avoidTolls && (g.flags[e] & 1))) continue
      const next = reverse ? from[e] : g.end[e]
      if (next === other && end - begin > 1) continue
      if (before >= 0 && g.banned.has(reverse ? e * BASE + before : before * BASE + e)) continue
      const maneuver = before < 0 ? 0 : reverse ? turn(g, next, via, other) : turn(g, other, via, next)
      const t = stopped + maneuver + g.duration[e]
      if (t <= limit && t < time[e]) {
        time[e] = t
        queues[t].push(e)
      }
    }
  }
  best[origin] = 0
  relax(origin, -1, 0)
  for (let t = 0; t <= limit; t++) {
    const bucket = queues[t]
    for (let k = 0; k < bucket.length; k++) {
      const e = bucket[k]
      if (time[e] !== t) continue
      const v = reverse ? from[e] : g.end[e]
      if (t < best[v]) best[v] = t
      relax(v, e, t)
    }
  }
  return best
}

export async function commuteScreen(home: CommutePoint, points: CommutePoint[], avoidTolls: boolean): Promise<RoadScreen> {
  const g = await graph(), index = buildRoadIndex(g)
  const a = snap(g, index, home)
  if (!a) throw new RouteGap('No street within 500 m of this ZIP reference point. Try a nearby ZIP.')
  const targets = points.map(p => snap(g, index, p))
  const am = screen(g, index, a.id, avoidTolls, false)
  const pm = screen(g, index, a.id, avoidTolls, true)
  const seconds = (t: number) => t === INF ? null : Math.ceil(t / 10)
  const pairs = targets.map((b): RoadPair => b
    ? [seconds(am[b.id]), seconds(pm[b.id]), Math.round(Math.max(a.distance, b.distance))]
    : null)
  return {pairs, roadDate: metadata.dataAsOf, homeSnap: Math.round(a.distance)}
}
