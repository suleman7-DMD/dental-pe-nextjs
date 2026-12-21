import {areaBounds,intervals,type DriveMinutes,type Direction,type Area} from '../maps/catchment'
import type {Point} from './model'

export type Range = {unit:'mi'; value:number} | {unit:'min'; value:DriveMinutes;direction?:Direction}
export const defaultRange:Range = {unit:'mi',value:4}
export const directions={to:'To pin',from:'From pin',both:'Both ways'} as const
export const rangeText = (r:Range) => r.value+' '+r.unit+(r.unit==='min'?' '+directions[r.direction??'from'].toLowerCase():'')
export function validRange(r:Range) {
  return !!r && (r.unit==='mi' ? Number.isFinite(r.value) && r.value>=.25 && r.value<=15 :
    r.unit==='min' && intervals.includes(r.value) && (r.direction===undefined||Object.hasOwn(directions,r.direction)))
}
export function validPoint(p:unknown):p is Point {
  return Array.isArray(p) && p.length===2 && p.every(Number.isFinite) &&
    p[0]>=-89.5 && p[0]<=-87.2 && p[1]>=40.6 && p[1]<=42.8
}
// Same local projection as the ZIP circles and the geography builder.
export const X=51.47, Y=69.05
export type Bounds = [number,number,number,number]
export type Footprint = {
  bounds:Bounds
  area:Area
  squareMiles:number
  inside:(x:number,y:number)=>boolean
  partial:boolean
}
type Edge = [number,number,number,number]
const rings=(shape:Area)=>shape.type==='Polygon'?[shape.coordinates]:shape.coordinates
const row=(y:number)=>Math.floor(y*Y*2)

/** Only test edges in the latitude strip of the query. Even/odd is valid for
 * the non-overlapping multipolygons returned by the road contour generator.
 * A point on a hole boundary belongs to the polygon, just as in pointTest. */
export function polygonIndex(shape:Area) {
  const [w,s,e,n]=areaBounds(shape)
  const stripes=new Map<number,Edge[]>()
  let squareMiles=0
  for(const poly of rings(shape)) for(const [k,ring] of poly.entries()) {
    let area=0
    for(let i=1;i<ring.length;i++) {
      const [x,y]=ring[i-1], [u,v]=ring[i]
      if(x===u && y===v)continue
      area+=((x-w)*(v-s)-(u-w)*(y-s))
      const edge:Edge=[x,y,u,v]
      for(let j=row(Math.min(y,v));j<=row(Math.max(y,v));j++) {
        const strip=stripes.get(j)
        if(strip)strip.push(edge)
        else stripes.set(j,[edge])
      }
    }
    squareMiles+=(k?-1:1)*Math.abs(area)*X*Y/2
  }
  const inside=(x:number,y:number)=>{
    if(x<w||x>e||y<s||y>n)return false
    let hit=false
    for(const [a,b,c,d] of stripes.get(row(y))??[]) {
      if(x>Math.max(a,c)||y<Math.min(b,d)||y>Math.max(b,d))continue
      if(x>=Math.min(a,c) && Math.abs((x-a)*(d-b)-(y-b)*(c-a))<1e-12)return true
      if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a)hit=!hit
    }
    return hit
  }
  // Test the full circumference against coverage, including short gaps
  // between sampled vertices. A ZIP mailing boundary is never a hard edge.
  const encloses=([x,y]:Point,r:number)=>{
    if(!inside(x,y))return false
    for(let i=row(y-r/Y);i<=row(y+r/Y);i++) {
      for(const [a,b,c,d] of stripes.get(i)??[]) {
        if(Math.min(a,c)>x+r/X || Math.max(a,c)<x-r/X)continue
        const dx=(c-a)*X,dy=(d-b)*Y, ax=(x-a)*X,ay=(y-b)*Y
        const t=Math.max(0,Math.min(1,(ax*dx+ay*dy)/(dx*dx+dy*dy)))
        if((ax-t*dx)**2+(ay-t*dy)**2<r*r)return false
      }
    }
    return true
  }
  return {inside,encloses,squareMiles,bounds:[w,s,e,n] as Bounds}
}

export function circlePoints([x,y]:Point,miles:number,steps=128):Point[] {
  const ring=Array.from({length:steps},(_,i):Point=>{
    const t=2*Math.PI*i/steps
    return [x+miles*Math.cos(t)/X,y+miles*Math.sin(t)/Y]
  })
  ring.push(ring[0])
  return ring
}
export function footprint(coverage:ReturnType<typeof polygonIndex>, point:Point, range:Range, roads?:Area):Footprint {
  if(!validRange(range) || !validPoint(point))throw Error('Invalid study area')
  if(range.unit==='min') {
    if(!roads)throw Error('A road contour is required')
    const index=polygonIndex(roads)
    const partial=rings(roads).some(poly=>poly[0].some(([x,y])=>!coverage.inside(x,y)))
    return {area:roads,...index,partial}
  }
  const [x,y]=point,r=range.value
  return {
    bounds:[x-r/X,y-r/Y,x+r/X,y+r/Y],
    area:{type:'Polygon',coordinates:[circlePoints(point,r)]},
    squareMiles:Math.PI*r*r,
    inside:(u,v)=>((x-u)*X)**2+((y-v)*Y)**2<=r*r,
    partial:!coverage.encloses(point,r),
  }
}

export function spatialIndex<T>(rows:T[],position:(value:T)=>number[]) {
  const cells=new Map<number,T[]>()
  const col=(lon:number)=>Math.floor(lon*X), row=(lat:number)=>Math.floor(lat*Y)
  for(const value of rows) {
    const p=position(value),key=col(p[0])*10000+row(p[1])
    const cell=cells.get(key)
    if(cell)cell.push(value)
    else cells.set(key,[value])
  }
  return ([w,s,e,n]:Bounds,each:(value:T)=>void)=>{
    for(let x=col(w);x<=col(e);x++)for(let y=row(s);y<=row(n);y++) {
      const cell=cells.get(x*10000+y)
      if(cell)for(const value of cell)each(value)
    }
  }
}
