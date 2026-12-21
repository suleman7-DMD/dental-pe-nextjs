import {summarizeWeights,type Area,type DemandDataset} from '../maps/catchment'
import {areas} from '../directory/markets'
import type {Index} from '../opportunities/recommend'
import {footprint,polygonIndex,spatialIndex,validPoint,type Range,type Footprint} from './footprint'
import type {Dot,Inventory,Point} from './model'
import version from './market-version.json'

export type Site = {point:Point; zip:string; office?:string; label?:string; street?:boolean}
export type Study = {site:Site; range:Range}
export type Town = {code:string; name:string; population:number[]; units:number|null}
// [lattice index, ZIP, place, population, population margin, median household
// income, under 18 per thousand, recent units per thousand, residents <.75 mi,
// primary jobs by workplace, primary jobs by residence]
export type Sample = [number,number,number,number,number,number,number,number,number,number,number]
export interface ContextData {
  version:1
  zips:string[]
  places:Town[]
  blocks:number[]
  workforce:{extra:Point[];counts:number[];year:2024}
  boundary:Area
  grid:{width:number; height:number; step:number; left:Point; miles:3; samples:Sample[]}
}
export const sameSite=(a:Site,b:Site)=>a.point[0]===b.point[0]&&a.point[1]===b.point[1]
export const officeSite=(d:Dot):Site=>({point:d.point,zip:d.row.zip,office:d.row.id,label:d.row.office.address||d.row.name})
export const siteKey=({site:{point},range}:Study)=>[...point,range.unit,range.value,...range.unit==='min'?[range.direction??'from']:[]].join('/')
export const townChange=({population:p}:Town)=>p[0]>0?100*(p[5]/p[0]-1):null

async function getFile<T>(path:string,digest:string) {
  const response=await fetch('/data/'+path+'?v='+digest.slice(0,12))
  if(!response.ok)throw Error('Local estimates unavailable')
  const bytes=await response.arrayBuffer()
  // Bind the block crosswalk to its exact data edition, including row order.
  if(globalThis.crypto?.subtle) {
    const hash=await crypto.subtle.digest('SHA-256',bytes)
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==digest)
      throw Error('Geography version mismatch')
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T
}
export async function loadStudy() {
  const [data,context]=await Promise.all([
    getFile<DemandDataset>('catchments/demand.json',version.demand),
    getFile<ContextData>('market-context-v1.json',version.context),
  ])
  if(data.version!==1 || data.vintage!==version.vintage || data.anchors.length!==version.blocks ||
    context.workforce?.year!==2024||context.workforce.counts.length!==5*(version.blocks+context.workforce.extra.length)||
    context.version!==1 || context.blocks.length!==version.blocks || !context.grid.samples.length ||
    !data.anchors.every(p=>validPoint([p[0],p[1]]) || (p[0]>-90 && p[0]<-87 && p[1]>40 && p[1]<43)))
    throw Error('Incomplete Census geography')
  return geography(data,context)
}

export function geography(data:DemandDataset,context:ContextData) {
  const coverage=polygonIndex(context.boundary)
  const {anchors,tracts}=data
  const stride=context.places.length+1
  const blockZip=context.blocks.map(c=>context.zips[Math.floor(c/stride)-1])
  const blockPlace=context.blocks.map(c=>c%stride)
  const {extra,counts}=context.workforce
  const candidates=spatialIndex(anchors.map((_,i)=>i),i=>anchors[i])
  const workplaces=spatialIndex(extra.map((_,i)=>i),i=>extra[i])
  function demand(f:Footprint,scope:Set<string>,overlap?:Footprint) {
    const weights=new Map<number,[number,number,number]>()
    const towns=new Map<number,number>()
    let count=0,marginKnown=true
    let work=0,resident=0,health=0,retail=0,education=0
    // Published block-level job totals have a separate crosswalk. A site can
    // have workplaces even where residential weights or addresses are absent.
    const jobs=(i:number)=>{
      work+=counts[5*i];resident+=counts[5*i+1]
      retail+=counts[5*i+2];education+=counts[5*i+3];health+=counts[5*i+4]
    }
    workplaces(f.bounds,i=>{
      const [x,y]=extra[i]
      if(f.inside(x,y)&&(!overlap||overlap.inside(x,y)))jobs(i+anchors.length)
    })
    candidates(f.bounds,i=>{
      const [x,y,t,p,h]=anchors[i]
      if(!f.inside(x,y) || overlap && !overlap.inside(x,y))return
      jobs(i)
      count++
      const w=weights.get(t)??[0,0,0]
      w[0]+=p
      w[1]+=h
      if(scope.has(blockZip[i]))w[2]+=p
      weights.set(t,w)
      const site=blockPlace[i],tract=tracts[t]
      if(p && tract.populationMoe==null)marginKnown=false
      if(site && p && tract.population!=null && tract.blockPopulation>0)
        towns.set(site,(towns.get(site)??0)+p*tract.population/tract.blockPopulation)
    })
    const totals=summarizeWeights(tracts,weights,count)
    const municipalities=Array.from(towns,([id,residents])=>({town:context.places[id-1],residents}))
      .sort((a,b)=>b.residents-a.residents)
    const balance=!f.partial&&work>=1000&&resident>=1000?work/resident:null
    return {...totals,municipalities,marginKnown,employment:{work,resident,health,retail,education,balance}}
  }
  return {context,demand,coverage,data}
}
export type Geography=ReturnType<typeof geography>

export function supplyScope(index:Index) {
  const missing=index.rows.flatMap(r=>!r.point?[areas[r.zip]?.bounds]:[])
  const scope=new Set(index.regions.map(r=>r.zip))
  return {missing,scope}
}

// The grid stores whole residents and whole sampling margins. Apply the
// identical precision at a pin so a tour and its evidence always reconcile.
export const stressedRatio=(population:number,margin:number,offices:number)=>
  Math.round((Math.round(population)-Math.round(margin))/(offices+1))

export function market(geo:Geography,index:Index,inventory:Inventory) {
  const {scope,missing}=supplyScope(index)
  const offices=spatialIndex(inventory.dots,d=>d.point)
  function measure(study:Study,roads?:Area) {
    const shape=footprint(geo.coverage,study.site.point,study.range,roads)
    const [w,s,e,n]=shape.bounds
    const unknownPins=missing.some(b=>!b||b[0]<=e&&b[1]<=n&&b[2]>=w&&b[3]>=s)
    const demand=geo.demand(shape,scope)
    const {population,trackedPopulationPct:covered,populationMoe:margin}=demand
    const dots:Dot[]=[]
    offices(shape.bounds,d=>{if(shape.inside(...d.point))dots.push(d)})
    const other=dots.filter(d=>d.row.zip!==study.site.zip)
    const gap=shape.partial?'Boundary crosses the Census study region. Resident totals cover only the modeled portion.':
      population==null || population<=0?'Too few populated blocks to measure this area.':
      covered==null || covered<95?'Directory ZIPs cover less than 95% of the modeled residents. Nearby supply may be missing.':
      unknownPins?'Some nearby offices have no reliable map pin. A ratio could overstate the gap.':
      !demand.marginKnown || margin>population*.2?'Population uncertainty is too high for a fair comparison.':
      !dots.length?'No mapped offices in this area. Check missing addresses and widen the boundary.':''
    const fragile=!!population && (population<5000 || dots.length<10)
    const ratio=gap||!population?null:Math.round(Math.round(population)/dots.length)
    const adjusted=ratio==null?null:stressedRatio(population!,margin,dots.length)
    const density=population && shape.squareMiles>0?Math.round(population/shape.squareMiles):null
    return {study,shape,demand,dots,gap,fragile,ratio,adjusted,other,density}
  }
  function overlap(a:Measurement,b:Measurement) {
    const ids=new Set(a.dots.map(d=>d.row.id))
    const shared=geo.demand(a.shape,scope,b.shape)
    const residents=shared.blockCount?shared.population:0
    const left=a.demand.population,right=b.demand.population
    const parts=residents!=null&&left&&right&&!a.shape.partial&&!b.shape.partial?
      [Math.max(0,left-residents),residents,Math.max(0,right-residents)]:undefined
    return {offices:b.dots.filter(d=>ids.has(d.row.id)).length,residents,parts}
  }
  return {measure,overlap}
}
export type Measurement=ReturnType<ReturnType<typeof market>['measure']>
export type MarketEngine=ReturnType<typeof market>
