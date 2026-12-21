import type {RoadAreas,DemandDataset} from '../maps/catchment'
import type {RoadPair} from '../maps/commute'
import type {Dot} from './model'
import type {Measurement} from './study'

export function bandsFrom(code:string|undefined,size:number) {
  if(!code||code.length!==4*Math.ceil(size/3))return
  try {
    const bytes=Uint8Array.from(atob(code),x=>x.charCodeAt(0))
    if(bytes.length===size&&bytes.every(b=>b===255||(b&15)<=5&&(b>>4)<=5))return bytes
  } catch {}
}

export function validPairs(data:RoadAreas,length:number) {
  return Array.isArray(data.pairs)&&data.pairs.length===length&&data.pairs.every(p=>p===null||
    Array.isArray(p)&&p.length===3&&p.slice(0,2).every(s=>s===null||Number.isInteger(s)&&s>=0&&s<=1200)&&
    Number.isFinite(p[2])&&p[2]>=0&&p[2]<=500)
}

/** Keep the common boundary for the headline and all detailed demographics.
 * As an independent sensitivity check, route the representative points for
 * the residential blocks and mapped practices. This measures junction time
 * without the contour's interpolated last leg. */
export function compareRoutes(m:Measurement,dots:Dot[],times:RoadPair[]|undefined,data:DemandDataset,bands?:Uint8Array) {
  const {range}=m.study
  if(range.unit!=='min')return
  const dir=range.direction??'from'
  const pass=(out:number,back:number,cap:number)=>(dir==='to'||out<=cap)&&(dir==='from'||back<=cap)
  const routes=new Map<string,RoadPair>()
  const routed:Dot[]=[],outside:Dot[]=[],missed:Dot[]=[],unknown:Dot[]=[]
  const inside=new Set(m.dots.map(d=>d.row.id))
  let same=0
  const checked=!!times&&times.length===dots.length
  if(checked)for(let i=0;i<dots.length;i++) {
    const pair=times[i],dot=dots[i],member=inside.has(dot.row.id)
    routes.set(dot.row.id,pair)
    if(pair&&pass(pair[0]??Infinity,pair[1]??Infinity,range.value*60)) {
      routed.push(dot)
      if(!pair[0]&&!pair[1])same++
      if(!member)outside.push(dot)
    } else if(member) {
      if(!pair)unknown.push(dot)
      else missed.push(dot)
    }
  }
  let population=0,unlinked=0,known=true
  if(bands&&bands.length===data.anchors.length) {
    for(let i=0;i<bands.length;i++) {
      const b=bands[i]
      if(b!==255&&!pass(b&15,b>>4,range.value/5))continue
      const [x,y,j,n]=data.anchors[i]
      if(!n||b===255&&!m.shape.inside(x,y))continue
      const t=data.tracts[j]
      if(t.population==null||!t.blockPopulation) {known=false;continue}
      const weight=n*t.population/t.blockPopulation
      if(b===255)unlinked+=weight
      else population+=weight
    }
  } else known=false
  return {checked,routes,routed,missed,outside,unknown,same,population:known?Math.round(population):null,unlinked:known?Math.round(unlinked):null}
}
export type RouteCheck=NonNullable<ReturnType<typeof compareRoutes>>
