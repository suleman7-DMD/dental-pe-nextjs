import {validPoint,X,Y} from './footprint'
import type {Point} from './model'
import type {Site} from './study'
import {distanceMiles} from '../opportunities/geography'
import streets from './streets-version.json'

// Number range on one side of a road, parity, then a delta-encoded polyline.
type Span=[number|string,number|string,number,...number[]]
export type Streets=Record<string,Span[]>
export type Partition=Record<string,Streets>
export function partition(zip:string){return Number(zip)%streets.versions.length}
export async function loadStreets(i:number):Promise<Partition> {
  const version=streets.versions[i]
  const r=await fetch('/data/streets-2025/'+i+'.gz?v='+version.slice(0,12),{referrerPolicy:'no-referrer'})
  if(!r.ok)throw Error('Street data unavailable')
  let bytes=await r.arrayBuffer()
  // Some CDNs send content-encoding gzip, others serve a gzip file.
  if(new Uint8Array(bytes)[0]===31) {
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    bytes=await new Response(stream).arrayBuffer()
  }
  if(globalThis.crypto?.subtle) {
    const hash=await crypto.subtle.digest('SHA-256',bytes)
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==version)
      throw Error('Street data version mismatch')
  }
  return JSON.parse(new TextDecoder().decode(bytes))
}

export function coordinateSite(input:string):Site|undefined {
  const m=/^\s*\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*°?(?:,\s*|\s+)(-?\d{1,3}(?:\.\d+)?)\s*°?\s*\)?\s*$/.exec(input)
  if(!m)return
  const point:Point=Number(m[1])<0?[Number(m[1]),Number(m[2])]:[Number(m[2]),Number(m[1])]
  if(validPoint(point))return {point,zip:'',label:point[1].toFixed(5)+', '+point[0].toFixed(5)}
}
const replacements:Record<string,string>={
  north:'n',east:'e',west:'w',south:'s',northeast:'ne',northwest:'nw',southeast:'se',southwest:'sw',
  avenue:'ave',av:'ave',street:'st',boulevard:'blvd',road:'rd',drive:'dr',lane:'ln',place:'pl',terrace:'ter',
  highway:'hwy',parkway:'pkwy',circle:'cir',court:'ct',route:'rte',trail:'trl',square:'sq',plaza:'plz',center:'ctr',
}
const normalize=(s:string)=>s.toLowerCase().replace(/['’.]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
  .split(' ').map(t=>Object.hasOwn(replacements,t)?replacements[t]:t).join(' ')
const number=/^(?:(\d{1,3})([NSEW]))?(\d{1,6})$/i
function split(value:string|number) {
  const m=number.exec(String(value))
  if(m)return {prefix:m[1]?Number(m[1])+m[2].toUpperCase():'',value:Number(m[3])}
}
export function addressQuery(input:string,city?:string) {
  const m=/^\s*((?:\d{1,3}[nsew])?\d{1,6})\s+(.+?)[,\s]+(6[01]\d{3})(?:-\d{4})?\s*$/i.exec(input)
  if(!m)return
  let street=normalize(m[2].split(/,|#|\b(?:ste|suite|apt|unit|fl|floor|il|illinois)\b/i)[0])
  const suffix=city&&normalize(city)
  if(suffix&&street.endsWith(' '+suffix))street=street.slice(0,-suffix.length-1)
  const num=split(m[1])
  if(!street||!num)return
  return {num,house:m[1].toUpperCase(),street,zip:m[3]}
}
function interpolate(line:number[],fraction:number) {
  let length=0
  for(let i=2;i<line.length;i+=2)length+=Math.hypot(line[i]*X,line[i+1]*Y)
  if(!length)return
  let remaining=length*fraction,x=line[0],y=line[1]
  for(let i=2;i<line.length;i+=2) {
    const d=Math.hypot(line[i]*X,line[i+1]*Y)
    if(!d)continue
    const t=Math.min(remaining/d,1)
    x+=t*line[i];y+=t*line[i+1]
    remaining-=d
    if(remaining<=0)break
  }
  const p:Point=[x/1e5-88,y/1e5+42]
  if(validPoint(p))return p
}

// A quarter mile can change even the smallest study. If several ranges
// fit, warn only when every estimate is that far from the directory pin.
export function pinDisagreement(pin:Point|undefined,sites:Site[]) {
  if(!pin||!sites.length)return
  const nearest=Math.min(...sites.map(s=>distanceMiles(s.point,pin)))
  if(nearest>.25)return nearest
}

// No nearest-number fallback. Enumerate overlapping ranges and ambiguities
// so the user can choose a street and then refine the pin on the map.
export function streetSites(query:ReturnType<typeof addressQuery>,data?:Partition) {
  const results:Site[]=[]
  if(!query||!data)return results
  const {num,house,street,zip}=query
  const matches=Object.entries(data[zip]??{}).map(([name,spans])=>({name,spans,key:normalize(name)}))
  const exact=matches.filter(x=>x.key===street)
  const options=exact.length?exact:matches.filter(({key})=>key.replace(/^[nsew]{1,2} /,'')===street)
  for(const {name,spans} of options)for(const [a,b,parity,...line] of spans) {
    const start=split(a),end=split(b)
    if(!start||!end||start.prefix!==num.prefix||end.prefix!==num.prefix||
      parity&&num.value%2!==parity%2)continue
    const lo=start.value,hi=end.value
    if(num.value<Math.min(lo,hi)||num.value>Math.max(lo,hi))continue
    const point=interpolate(line,lo===hi ? .5 : (num.value-lo)/(hi-lo))
    if(point&&!results.some(r=>r.label===house+' '+name&&Math.hypot((r.point[0]-point[0])*X,(r.point[1]-point[1])*Y)<.015))
      results.push({point,zip,label:house+' '+name,street:true})
  }
  return results
}
