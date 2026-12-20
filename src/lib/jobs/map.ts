import {estimated} from '../directory/edition'
import type {Search} from '../opportunities/recommend'
import type {MapData} from '../opportunities/colors'
import type {Results,Settings} from './board'

export const jobKey=[
  {label:'Paid path',color:'#8248ad'}, {label:'2027',color:'#008660'}, {label:'New grads',color:'#2969cc'},
  {label:'Other ad',color:'#d0631b'}, {label:'Unknown',color:'#91a0a8'},
]
export function jobMap(search:Search,results:Results,settings:Settings):MapData {
  const legend=jobKey.map(k=>({...k,count:0}))
  const features:GeoJSON.Feature<GeoJSON.Point>[]=[]
  const atPin=new Map<string,number>()
  let missing=0,approx=0
  const allAds=new Set(results.active.map(m=>m.ad.office))
  for(const {row,eligible} of search.byId.values()) {
    const ads=results.offices.get(row.id)
    // Hide offices excluded by a job filter. Optional context adds genuinely
    // unknown locations without recoloring unrelated jobs as unknown.
    if(!ads && (!settings.context || !eligible || allAds.has(row.id))) continue
    if(!row.point) {missing++;continue}
    const i=!ads?4:ads.some(a=>a.flags.paid)?0:ads.some(a=>a.flags.class2027)?1:ads.some(a=>a.flags.grads)?2:3
    const key=legend[i]
    key.count++
    const pos=row.point.join(',')
    atPin.set(pos,(atPin.get(pos) || 0)+1)
    if(estimated(row.office)) approx++
    const qualifiers=ads?.flatMap(a=>[a.flags.paid?'Paid ownership path':'',a.flags.class2027?'Class of 2027':'',a.flags.grads?'New grads welcome':'']).filter(Boolean) || []
    const value=ads?[ads.length===1?'Dentist ad':ads.length+' ads',...new Set(qualifiers)].join(' · '):'No current ad known'
    features.push({type:'Feature',geometry:{type:'Point',coordinates:row.point},properties:{
      id:row.id,zip:row.zip,name:row.name,color:key.color,value,rank:5-i,ring:false,quiet:!ads,hot:!!ads,outside:false,context:false,
    }})
  }
  for(const f of features) f.properties!.atPin=atPin.get(f.geometry.coordinates.join(','))
  return {legend:legend.filter(k=>k.count),dots:{type:'FeatureCollection',features},missing,approx,
    hint:'One marker per office with a recently checked ad. Color priority is paid ownership path, Class of 2027, new graduates, then other ads. Confirm availability with the office.'}
}
// Keep the regional preview, area hover counts and ZIP shading in sync.
export function jobGeography(search:Search,jobs:Results):Search {
  const matches=[...jobs.offices.values()].map(rows=>rows[0].fit)
  const results=search.results.map(r=>({...r,matches:r.available.filter(f=>jobs.offices.has(f.row.id))}))
  return {...search,results,byZip:new Map(results.map(r=>[r.zip,r])),matches,picks:[],unranked:[]}
}
