import {estimated} from '../directory/edition'
import type {Fit, Index, Preferences, Result, Search} from './recommend'
import type {Finding} from './evidence'

export const themes = {
  job:'Job leads', hiring:'Hiring Now', fit:'My preferences', supply:'Local supply', team:'Practice type',
  support:'DSO support', development:'Mentorship', payment:'Insurance & fees', drive:'Drive limits', evidence:'Office evidence',
}
export type Theme = keyof typeof themes | `fact_${string}`
export interface Key {color:string; label:string; ring?:boolean}
const green = '#007968', orange = '#d95b1e', blue = '#436cbf', purple='#8055ac', gray = '#8795a2'
const unknown: Key = {color:gray,label:'Unknown'}
const related: Key = {color:orange,label:'Related lead',ring:true}
const outside: Key = {color:'#bcc3ca',label:'Outside search'}
export const supplyLegend: Key[] = [{color:'#117764',label:'4k+'},{color:'#58b6a4',label:'2–4k'},
  {color:'#c6e0dd',label:'Under 2k'},{color:'#d7d4cc',label:'Limited data'}]

export function defaultTheme(p:Preferences): Theme {
  if (p.rules.length) return 'fit'
  if (p.goal === 'scout') return 'supply'
  if (p.home) return 'drive'
  return 'job'
}

export function areaColor(r: Result) {
  if (!r.supplyFloor || !r.market.residents) return supplyLegend[3].color
  return supplyLegend[r.market.residents >= 4000 ? 0 : r.market.residents >= 2000 ? 1 : 2].color
}
export function themeTitle(theme: Theme, index: Index) {
  return theme.startsWith('fact_') ? index.byOption.get(theme.slice(5))?.label || 'Unavailable' : themes[theme as keyof typeof themes]
}
function direct(f: Fit, id:string) {
  return f.row.facts.get(id)?.kind === 'documented'
}
function factLevel(f?: Finding) {
  return f ? f.kind === 'documented' ? 0 : 1 : 2
}

function scheme(theme: Theme, search: Search, p: Preferences): {keys: Key[]; group:(fit:Fit)=>number; hint:string} {
  if (theme === 'job') return {
    keys:[{color:orange,label:'Dentist role'}, {color:green,label:'Careers page'}, {color:blue,label:'2+ names'}, unknown],
    group:f => f.role ? 0 : f.row.jobs ? 1 : f.row.names >= 2 ? 2 : 3,
    hint:'A role mention, careers link or office roster is a lead. Confirm openings directly.',
  }
  if (theme === 'fit') return {
    keys: search.positive.length ? [{color:green,label:'Documented'}, related,{color:blue,label:'Partial'}, unknown] :
      [{color:green,label:'In search'},unknown],
    group:f => !search.positive.length ? 0 : !f.hits.length ? 3 : !f.all ? 2 : f.exact === f.hits.length ? 0 : 1,
    hint:'Documented means evidence for all your positive choices. Leads and partial matches need further checks.',
  }
  if (theme === 'supply') return {
    keys:[{color:'#245570',label:'Office'}],group:()=>0,hint:'Darker ZIPs have more residents per listed office. Pale gray areas lack comparable evidence.',
  }
  if (theme === 'support') return {
    keys:[{color:purple,label:'Local brand'}, {color:blue,label:'Other DSO'}, unknown],
    group:f => direct(f,'local_support') ? 0 : direct(f,'dso') ? 1 : 2,
    hint:'Local brand means documented DSO support under a local name. Other DSO includes unknown branding. Gray leaves support open, even for dentist-owned practices.',
  }
  if (theme === 'development') return {
    keys:[{color:green,label:'Office evidence'}, {color:purple,label:'Group lead',ring:true}, unknown],
    group:f => factLevel(f.row.facts.get('mentorship')),
    hint:'Office evidence explicitly describes mentoring for dentists. Group programs need local confirmation. Ask who will be there on your clinical days. Check Hiring Now for recently checked ads.',
  }
  if (theme === 'team') return {
    keys:[{color:purple,label:'FQHC'}, {color:blue,label:'Affiliation'}, {color:green,label:'Independent'},
      {color:orange,label:'Other statement',ring:true},unknown],
    group:f=> direct(f,'fqhc') ? 0 : direct(f,'affiliated') ? 1 : direct(f,'independent') ? 2 :
      ['family_owned','private','dentist_owned','community_clinic','national_brand'].some(k => direct(f,k)) ? 3 : 4,
    hint:'Affiliation includes named group or support relationships. Other statements may describe brand, clinic type or ownership.',
  }
  if (theme === 'payment') return {
    keys:[{color:purple,label:'FFS + network'}, {color:green,label:'FFS'}, {color:blue,label:'Out of network'},
      {color:orange,label:'Other policy'},unknown],
    group:f => direct(f,'fee_for_service') ? direct(f,'network') ? 0 : 1 :
      direct(f,'out_of_network') ? 2 : f.row.signals.has('payment') ? 3 : 4,
    hint:'FFS means fee for service. A billing model can coexist with network contracts. No payer shares are inferred.',
  }
  if (theme === 'evidence') return {
    keys:[{color:green,label:'Website'}, {color:blue,label:'Reviewed'}, {color:orange,label:'Records',ring:true},unknown],
    group:f => f.row.office.proof?.grade === 'direct' ? 0 : f.row.strong ? 1 : f.row.office.proof?.grade === 'supported' ? 2 : 3,
    hint:'How the location was checked. This does not describe staffing or hiring.',
  }
  if (theme === 'drive') return {
    keys:[{color:green,label:'Both fit'}, {color:orange,label:'Over limit'}, {color:gray,label:'No trip ≤60 min',ring:true}],
    group:f => !f.drive || f.drive[0] == null || f.drive[1] == null ? 2 :
      f.drive[0] <= p.morning*60 && f.drive[1] <= p.evening*60 ? 0 : 1,
    hint:'Two separately modeled trips. No traffic forecast. Missing routes are unknown.',
  }
  const id = theme.slice(5)
  if (id.startsWith('plan_')) return {
    keys:[{color:green,label:'Office policy'},{...related,label:'Plan listing'},{color:purple,label:'Out of network'},unknown],
    group:f=>direct(f,'excluded_'+id) ? 2 : f.row.facts.has(id) ? factLevel(f.row.facts.get(id)) : 3,
    hint:'Office policy means the office specifically states it participates. An insurer listing is a lead. Exclusions here apply to this product alone.',
  }
  return {
    keys:[{color:green,label:'Documented'}, related, unknown],
    group:f => factLevel(f.row.facts.get(id)),
    hint:'Outlined leads need direct confirmation. Unknown means no usable evidence for this choice.',
  }
}

export function mapData(theme: Theme, search: Search, p: Preferences) {
  const {keys, group, hint} = scheme(theme,search,p)
  const legend = [...keys,outside].map(k => ({...k, count:0}))
  const features: GeoJSON.Feature<GeoJSON.Point>[] = []
  const atPin = new Map<string,number>()
  let missing = 0, approx = 0, hidden = 0
  // A single-fact preview uses the underlying preferences for context. Its
  // matching list also requires the previewed fact, including related leads.
  const focus = theme.startsWith('fact_') ? theme.slice(5) : ''
  const matches = p.matchesOnly && !focus ? new Set(search.matches.map(f => f.row.id)) : undefined
  for (const fit of search.byId.values()) {
    const {row} = fit
    if (p.matchesOnly && (focus ? !fit.eligible || !row.facts.has(focus) : !matches?.has(row.id))) {
      hidden++
      continue
    }
    if (!row.point) {missing++; continue}
    const pin = row.point.join(',')
    atPin.set(pin, (atPin.get(pin) || 0) + 1)
    // Never color an excluded office as a match. Show over-limit drives for
    // context only when the user has explicitly chosen the drive key.
    const contextual = theme === 'drive' && (fit.excluded === 'Over your drive limit' || fit.excluded === 'No trip within 60 min or missing road')
    const level = fit.eligible || contextual ? group(fit) : keys.length
    const key = legend[level]
    key.count++
    if (estimated(row.office)) approx++
    const quiet = level === keys.length || key.color === gray
    features.push({type:'Feature',geometry:{type:'Point', coordinates:row.point},
      properties:{id:row.id, zip:row.zip, name:row.name, color:key.color, value:key.label,
        rank:keys.length-level, ring:!!key.ring, quiet, outside:level === keys.length,
        hot:theme==='job' && level===0, context:theme==='supply'}})
  }
  for (const f of features) f.properties!.atPin = atPin.get(f.geometry.coordinates.join(','))
  return {hidden,dots:{type:'FeatureCollection' as const,features}, legend:legend.filter(k=>k.count), hint, approx, missing}
}
export type MapData = Omit<ReturnType<typeof mapData>, 'hidden'> & {hidden?:number}
