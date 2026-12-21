import type {Study} from './study'
import {siteKey} from './study'
import {validPoint,validRange} from './footprint'
import type {Area} from '../maps/catchment'

export const NOTEBOOK='chi-atlas-notebook-v1'
export type Watch=Study & {title:string;note:string;boundary?:Area;savedAt:string}
export type Visit={zip:string;day:string;days:number;office?:string}
export type Notebook={watches:Watch[];visits:Visit[]}
export const emptyBook:Notebook={watches:[],visits:[]}
const localZip=(s:unknown)=>typeof s==='string'&&/^6\d{4}$/.test(s)
const day=(s:unknown)=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)
const officeId=(s:unknown)=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(s)?s:undefined
const clean=(s:unknown,n:number)=>typeof s==='string'?s.slice(0,n):''

function validShape(area:Area|undefined):area is Area {
  if(!area || !Array.isArray(area.coordinates))return false
  const polys=area.type==='MultiPolygon'?area.coordinates:area.type==='Polygon'?[area.coordinates]:[]
  let count=0
  return polys.length>0&&polys.every(poly=>Array.isArray(poly)&&poly.length>0&&poly.every(ring=>
    Array.isArray(ring)&&ring.length>=4&&ring.every(p=>++count<=30000&&validPoint(p))))
}
export function readBook(text:string|null):Notebook {
  const value=JSON.parse(text||'{}')
  const watches:Watch[]=[],seen=new Set<string>()
  for(const w of Array.isArray(value?.watches)?value.watches:[]) {
    if(!w?.site || !validPoint(w.site.point) || !validRange(w.range) || !day(w.savedAt) ||
      !(localZip(w.site.zip)||w.site.zip==='') || seen.has(siteKey(w)))continue
    const road=w.range.unit==='min'
    const entry:Watch={site:{point:w.site.point,zip:w.site.zip,office:officeId(w.site.office),street:w.site.street===true||undefined,label:clean(w.site.label,110)||undefined},
      range:road?{unit:'min',value:w.range.value,direction:w.range.direction??'from'}:{unit:'mi',value:w.range.value},savedAt:w.savedAt,title:clean(w.title,90)||'Saved point',note:clean(w.note,3000)}
    if(road&&validShape(w.boundary))entry.boundary=w.boundary
    seen.add(siteKey(entry));watches.push(entry)
  }
  const visits:Visit[]=[],zips=new Set<string>()
  for(const v of Array.isArray(value?.visits)?value.visits:[]) {
    if(!v||!localZip(v.zip)||!day(v.day)||!Number.isInteger(v.days)||v.days<1||zips.has(v.zip))continue
    visits.push({zip:v.zip,day:v.day,days:v.days,office:officeId(v.office)})
    zips.add(v.zip)
  }
  return {watches,visits}
}
/** A deliberate pin can mark a ZIP, never a private point. Only an explicit
 * watch includes coordinates. Repeated visits on one Chicago day count once. */
export function visit(book:Notebook,zip:string,date:string,office?:string):Notebook {
  if(!localZip(zip)||!day(date))return book
  const prev=book.visits.find(v=>v.zip===zip)
  if(prev && prev===book.visits[0]&&prev.day===date&&prev.office===office)return book
  return {...book,visits:[{zip,day:date,office,days:(prev?.days??0)+Number(prev?.day!==date)},
    ...book.visits.filter(v=>v.zip!==zip)]}
}
export function watch(book:Notebook,entry:Watch,remove=false) {
  const keep=book.watches.filter(w=>siteKey(w)!==siteKey(entry))
  return {...book,watches:remove?keep:[entry,...keep]}
}
