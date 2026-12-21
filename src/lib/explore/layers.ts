import {number} from '../directory/markets'
import type {Pocket} from './pockets'
export const layers={
  localIncome:{name:'Household income',short:'Income',colors:['#63378e','#aa77c9','#e6c9da','#d5e5c6','#83d299','#19ac93','#047877'],
    stops:[40000,60000,80000,100000,120000,150000,190000],labels:['$40k','$100k','$190k+'],get:(s:Pocket)=>s.income},
  localKids:{name:'Residents under 18',short:'Under 18',colors:['#5347bb','#8676ec','#91b7f9','#cbdaf3','#ffc47e','#ff9146','#dc404b'],
    stops:[8,12,16,20,24,28,32],labels:['8%','20%','32%+'],get:(s:Pocket)=>s.kids},
  localHomes:{name:'Units built since 2020',short:'Newer homes',colors:['#9ea3cb','#a7b8d4','#9ad6cb','#6ddbb7','#3ac895','#0b9b8c','#007163'],
    stops:[0,.5,1,2,4,7,10],labels:['0%','2%','10%+'],get:(s:Pocket)=>s.built},
  localSupply:{name:'Residents per office',short:'Competition',colors:['#5144cd','#7468f8','#699cf9','#bbcce1','#ffc882','#ff893c','#ff4738'],
    stops:[900,1300,1700,2100,2700,3500,4700],labels:['900','2,100','4,700+'],get:(s:Pocket)=>s.ratio},
  localWork:{name:'Workplace jobs per resident job',short:'Workplaces',colors:['#983f99','#c37fb3','#dbb6cc','#d2d9ed','#8ab6df','#3281ba','#145278'],
    stops:[.2,.4,.7,1,1.5,2.5,4],labels:['0.2×','1×','4×+'],get:(s:Pocket)=>s.resident>=1000&&s.work>=1000?s.work/s.resident:null},
  localDensity:{name:'Residents per mi²',short:'Density',colors:['#483695','#5a68c5','#489acf','#43bac3','#67dcb9','#f8de7a','#ff8c55'],
    stops:[500,1200,2000,3500,6000,10000,18000],labels:['500','3,500','18k+'],get:(s:Pocket)=>s.population/(Math.PI*9)},
}
export type PocketLayer=keyof typeof layers
export const isLayer=(shade:string):shade is PocketLayer=>Object.hasOwn(layers,shade)
export const layerLabels=Object.fromEntries(Object.entries(layers).map(([k,v])=>[k,v.name+' · 3 mi'])) as Record<PocketLayer,string>

export function layerLabel(key:PocketLayer,value:number|null) {
  if(value==null)return 'Limited data'
  if(key==='localWork')return value.toFixed(2)+'× jobs'
  if(key==='localIncome')return '$'+number(Math.round(value/1000))+'k'+(value>=200000?'+':'')
  if(key==='localKids'||key==='localHomes')return value.toFixed(1)+'%'
  return number(Math.round(value))+(key==='localDensity'?' / mi²':' / office')
}
