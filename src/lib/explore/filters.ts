import type {Prospect} from '../opportunities/evidence'
import type {Region} from '../opportunities/recommend'
import type {AdMap,Inventory,Reference} from './model'
import {equity,incomePosition,pattern} from './insights'

export const quick={ads:'Current ads',newGrads:'New grads',equity:'Buy-in mentions',saved:'Saved offices'}
export type Quick=keyof typeof quick
export const areaOptions={
  all:'All areas',city:'Chicago',suburbs:'Outside Chicago',thinner:'More residents per office',cluster:'More offices per resident',
  reversal:'Ratio crosses the midpoint',income:'Above typical household income',dense:'8,000+ residents / sq mi',
}
export interface Filters {
  quick:Quick[]; area:keyof typeof areaOptions; traits:string[]; leads:boolean
}
export const emptyFilters:Filters={quick:[],area:'all',traits:[],leads:false}
export const filterCount=(filter:Filters)=>filter.traits.length+filter.quick.length+Number(filter.area!=='all')
export function toggle<T>(arr:T[],k:T) {return arr.includes(k)?arr.filter(el=>el!==k):[...arr,k]}

/** Preview exactly how many mapped offices would remain after adding a
 * criterion. The initial lens coloring is not itself a user selection. */
export function availableTraits(data:Inventory,leads:boolean) {
  const counts=new Map<string,number>()
  for(const dot of data.dots) {
    if((data.chosen||data.filtered)&&!dot.highlight)continue
    for(const [k,fact] of dot.row.facts)
      if(leads || fact.kind==='documented')counts.set(k,(counts.get(k)??0)+1)
  }
  return counts
}
export function filterFor(filters:Filters,ads:AdMap,saved:Set<string>,ref:Reference) {
  if(!filterCount(filters))return
  function areaTest(r:Region) {
    switch(filters.area) {
      case 'city':return r.market.city==='Chicago'
      case 'suburbs':return r.market.city!=='Chicago'
      case 'thinner':return pattern(r,ref)==='bothHigh'
      case 'cluster':return pattern(r,ref)==='bothLow'
      case 'reversal':return ['inflow','outflow'].includes(pattern(r,ref))
      case 'income':return incomePosition(r,ref)==='higher'
      case 'dense':return (r.density??0)>=8000
      default:return true
    }
  }
  return (p:Prospect,r:Region)=>areaTest(r)&&filters.quick.every(k=>{
    switch(k) {
      case 'ads':return ads.has(p.id)
      case 'newGrads':return ads.get(p.id)?.some(x=>x.listing.ad.newGrads==='yes')
      case 'equity':return equity(p)
      case 'saved':return saved.has(p.id)
    }
  })&&filters.traits.every(k=>{
    const f=p.facts.get(k)
    return !!f && (filters.leads || f.kind==='documented')
  })
}
