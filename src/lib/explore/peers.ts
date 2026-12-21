import {distanceMiles} from '../opportunities/geography'
import type {Measurement} from './study'
import type {Neighborhoods,Pocket} from './pockets'
import {median} from './model'

export type Peer={sample:Pocket;distance:number;fit:number}
export type Comparison=Peer&{why:string}
const workMix=(work:number,resident:number)=>work<1000||resident<1000?0:work/resident>=2?2:work/resident<=.5?-1:1

/** Every comparison uses a fresh three-mile reading. Find matches on
 * demand first. Only after choosing the closest fit in each ZIP do we
 * inspect supply, avoiding a deliberate bias toward favorable outliers. */
export function matchMarkets(reading:Measurement,n:Neighborhoods) {
  const {demand:d,study:{site,range}}=reading
  const income=d.medianIncome?.value,kids=d.under18Pct,pop=d.population,employment=d.employment
  if(range.unit!=='mi'||range.value!==3||!income||kids==null||!pop||reading.gap||pop<5000)return
  const activity=workMix(employment.work,employment.resident)
  const byZip=new Map<string,Peer>()
  for(const s of n.samples) {
    if(!s.ratio||s.inner<850||s.zip===site.zip||workMix(s.work,s.resident)!==activity)continue
    if(d.medianIncome?.topCoded !== (s.income>=200000))continue
    const i=Math.abs(s.income/income-1)/.15,k=Math.abs(s.kids-kids)/4,p=Math.abs(s.population/pop-1)/.25
    if(Math.max(i,k,p)>1)continue
    const distance=distanceMiles(site.point,s.point)
    if(distance<6)continue
    const fit=i+k+p
    const a=byZip.get(s.zip)
    if(!a||a.fit>fit)byZip.set(s.zip,{sample:s,distance,fit})
  }
  const matches=[...byZip.values()].sort((a,b)=>a.fit-b.fit||a.sample.id-b.sample.id)
  const choices:Comparison[]=[]
  const add=(why:string,options:Peer[])=>{
    const peer=options.find(s=>choices.every(t=>distanceMiles(t.sample.point,s.sample.point)>=4))
    if(peer)choices.push({why,...peer})
  }
  add('Closest match',matches)
  const sorted=[...matches].sort((a,b)=>a.sample.ratio!-b.sample.ratio!)
  if(reading.ratio&&reading.adjusted) {
    add('Lighter supply',[...sorted].reverse().filter(p=>p.sample.adjusted!>reading.ratio!*1.1))
    add('Heavier supply',sorted.filter(p=>p.sample.ratio!<reading.adjusted!*.9))
  }
  while(choices.length<3) {
    const before=choices.length
    add('Similar market',matches)
    if(choices.length===before)break
  }
  return {choices,matches,mid:median(matches.map(m=>m.sample.ratio!))}
}
export type Peers=NonNullable<ReturnType<typeof matchMarkets>>
