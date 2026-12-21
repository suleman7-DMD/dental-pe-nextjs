import {isLayer,layerLabels,type PocketLayer} from './layers'
import {hiring,type Pair} from '../jobs/public'
import {income,number} from '../directory/markets'
import {safeWebsite} from '../directory/contact'
import type {Prospect} from '../opportunities/evidence'
import type {Index,Region} from '../opportunities/recommend'
import {center,distanceMiles} from '../opportunities/geography'
import {people} from './geography'

export type Point=[number,number]
export type Lens='overview'|'practice'|'team'|'fees'|'access'|'hiring'|'ownership'|'market'|'compare'|'drive'
export type Shade=PocketLayer|'flow'|'none'|'heat'|'supply'|'income'|'density'|'balance'|'reach'|'evidence'|'share'|
  'under18'|'over65'|'bachelors'|'owners'|'newHomes'|'highIncome'
export const shades:Record<Shade,string>={
  flow:'Residents per office · 4 mi',...layerLabels,supply:'Residents per office · ZIP',heat:'Office heat map',
  income:'Median household income · ZIP',density:'Residents per sq mi · ZIP',balance:'Supply × income',reach:'4 mi from ZIP center',
  under18:'Residents under 18 · ZIP',over65:'Residents 65+',bachelors:'Bachelor’s or higher · age 25+',
  owners:'Owner-occupied homes',newHomes:'Housing built since 2020',highIncome:'Households earning $100k+',
  evidence:'Evidence coverage',share:'Highlighted share',none:'No shading',
}
export const lenses:Record<Lens,{label:string;short:string;title:string;shade:Shade}> = {
  overview:{label:'Overview',short:'Overview',title:'Market overview',shade:'flow'},
  practice:{label:'Practices',short:'Mix',title:'Practice mix',shade:'none'},
  team:{label:'Teams',short:'Teams',title:'Who works here',shade:'density'},
  fees:{label:'Fees & plans',short:'Fees',title:'Payment policies',shade:'income'},
  access:{label:'Hours & services',short:'Hours',title:'Hours & services',shade:'under18'},
  hiring:{label:'Hiring',short:'Hiring',title:'Hiring signals',shade:'heat'},
  ownership:{label:'Ownership',short:'Equity',title:'Ownership leads',shade:'flow'},
  market:{label:'Market',short:'Market',title:'Market context',shade:'balance'},
  compare:{label:'Compare traits',short:'Traits',title:'Compare traits',shade:'share'},
  drive:{label:'Drive time',short:'Drive',title:'Drive time',shade:'none'},
}
export const palette={
  mint:['#68ebce','#008565'], sky:['#72baff','#244cd8'], sun:['#ffd358','#e9770b'],
  rose:['#ff7f94','#c7205c'], lilac:['#bf9bff','#872adb'], ice:['#91e7ff','#007d9d'],
  neutral:['#93a2c3','#6b778d'], lime:['#def774','#718200'], office:['#f4f6ff','#242654'],
  hiring:['#ffdf4e','#ffb521'], equity:['#f592ff','#af25ce'],
} as const
export type Color=keyof typeof palette
export type Group={id:string;label:string;color:Color;info:string;test:(r:Prospect)=>boolean;ring?:boolean}
export type Bin=Group & {count:number}
export const documented=(r:Prospect,k:string)=>r.facts.get(k)?.kind==='documented'
const any=(...ids:string[])=>(r:Prospect)=>ids.some(k=>documented(r,k))
const group=(id:string,label:string,color:Color,info:string,test=any(id),ring=false):Group=>({id,label,color,info,test,ring})
const rest=(label='Unknown',info='No qualifying evidence for these categories.')=>group('unknown',label,'neutral',info,()=>true)
export type AdMap=Map<string,Pair[]>
export function currentAds(pairs:Pair[],now:number,unavailable:boolean) {
  const result:AdMap=new Map()
  if(!unavailable) for(const p of pairs) {
    if(!hiring(p.listing,now)) continue
    const id=p.listing.ad.office
    if(!result.has(id)) result.set(id,[])
    result.get(id)!.push(p)
  }
  return result
}
export type Traits=[string,string]
export function groups(lens:Lens,index:Index,ads:AdMap,traits:Traits):Group[] {
  switch(lens) {
    case 'overview':return [
      group('equity','Buy-in mentioned','equity','This office mentions a path to ownership. Confirm terms and timing.',any('partnership_path')),
      group('ad','Checked job ad','hiring','A recently checked dentist ad is tied to this office. Check availability directly.',r=>ads.has(r.id)),
      group('office','General office','office','One listed general dental office. Open its profile for the practice evidence.',()=>true),
    ]
    case 'ownership':return [
      group('equity','Buy-in mentioned','equity','The practice describes a possible equity path here. Ask about the agreement.',any('partnership_path')),
      group('path','Group program','lilac','A broader partnership program. Confirm whether this office participates.',r=>r.facts.get('partnership_path')?.kind==='lead',true),
      group('transition','Past transition','sun','The office has a documented change in its history. Current sale status is unknown.'),
      group('supported','DSO or FQHC','sky','Documented support or a federal designation. Check who can offer an ownership stake.',any('dso','local_support','fqhc')),
      group('independent','States independence','mint','An explicit statement of independence. Confirm ownership directly.'),
      group('ownership','Owner / private claim','ice','The practice describes ownership or private status. Verify control separately.',any('private','family_owned','dentist_owned')),
      rest('Other offices','No qualifying statement in these categories.'),
    ]
    case 'access':return [
      group('sunday','Open Sunday','lilac','Sunday hours appear for this practice. Check the specific schedule.'),
      group('extended','Saturday + evening','rose','Both Saturday and evening hours are mentioned. They may be on different days.',r=>documented(r,'saturday')&&documented(r,'evening')),
      group('saturday','Saturday hours','sky','Check whether weekends alternate.'),
      group('evening','Evening hours','mint','Evening availability is mentioned. Verify actual shifts.'),
      group('walk_ins','Walk-in care','sun','The office advertises walk-in care.'),
      group('tech','CBCT or same-day care','ice','The practice mentions CBCT or same-day dentistry. Ask what equipment is at this site.',any('cbct','same_day')),
      rest('Other / unknown'),
    ]
    case 'practice': return [
      group('fqhc','FQHC / look-alike','lilac','Documented federal designation, including look-alikes.'),
      group('local_support','Locally branded DSO','sun','Local name with documented DSO support. Legal ownership can differ.'),
      group('dso','Other DSO support','rose','An explicit support relationship. Check ownership separately.'),
      group('affiliation','Group or affiliation','ice','A named affiliation, national brand or dentist-owned group.',any('affiliated','dentist_group','national_brand')),
      group('ownership','Private or owner claim','lime','Described as independent, dentist-owned, family-owned or private. Independence requires its own evidence.',any('independent','private','family_owned','dentist_owned')),
      group('shared','Shared website','sky','One web domain at multiple buildings. The business relationship is unknown.',r=>r.shared>1),
      group('unique','Site at one building','mint','This web domain occurs at a single building in this directory. Other locations may exist.',r=>r.shared===1),
      rest('No site or signal','No usable domain or listed practice type in these categories.'),
    ]
    case 'team': return [
      group('owner_associate','Owner + associate','sun','Explicit roles at this location.'),
      group('solo','Solo statement','rose','An explicit solo practice statement.'),
      group('multi_dentist','Multiple dentists','mint','The practice reports multiple dentists here.'),
      group('roster4','4+ names','lilac','Four or more names on this location page.'),
      group('roster2','2–3 names','sky','Two or three names on this location page.'),
      group('single','One name','ice','A single name on the location page. Ownership and staffing remain open questions.',r=>r.names===1),
      rest('Roster unknown'),
    ]
    case 'fees': return [
      group('overlap','FFS + in-network','sun','Both fee-for-service and a network statement appear. Verify the product.',r=>documented(r,'fee_for_service') && documented(r,'network')),
      group('fee_for_service','Fee for service','mint','The billing policy says fee for service. Check network status separately.'),
      group('out_of_network','Out of network','lilac','An explicit policy. Verify the specific product.'),
      group('medicaid','Medicaid mention','rose','A positive policy mention. Check age, product and eligibility. Patient volume is unknown.',any('adult_medicaid','kids_medicaid','medicaid_mentioned')),
      group('access','Membership / sliding','ice','A membership plan or sliding fee schedule is described.',any('membership','sliding_fee')),
      group('plans','Plan or PPO mention','sky','An in-network statement, PPO or HMO mention. Verify the specific plan.',any('network','ppo','hmo')),
      rest('Other / unknown'),
    ]
    case 'hiring': return [
      group('confirmed','Confirmed opening','lilac','A current employer-confirmed opening.',r=>!!ads.get(r.id)?.some(p=>p.listing.ad.status==='confirmed_open')),
      group('class','Class of 2027 ad','mint','A checked ad explicitly recruits the Class of 2027.',r=>!!ads.get(r.id)?.some(p=>p.listing.ad.timing==='class2027')),
      group('grad','Other new grad ads','sky','A checked ad explicitly welcomes new graduates. Check Class of 2027 dots too.',r=>!!ads.get(r.id)?.some(p=>p.listing.ad.newGrads==='yes')),
      group('ad','Other checked ad','sun','A visible advertisement. Availability needs confirmation.',r=>ads.has(r.id)),
      group('dentist_role','Role mention','ice','Check this dated reference before assuming a current opening.',any('dentist_role'),true),
      group('jobs','Careers page','lilac','A place to check for openings. It can cover multiple offices.',any('jobs'),true),
      rest('Hiring unknown','No current matched ad or qualifying reference. The office may still be hiring.'),
    ]
    case 'market': return [
      group('direct','Direct evidence','mint','The directory has direct practice evidence.',r=>r.office.proof?.grade==='direct'),
      group('reviewed','Reviewed','sky','Reviewed office match without a direct grade.',r=>r.strong),
      rest('Other records','Check current operations before drawing conclusions about supply.'),
    ]
    case 'compare': {
      const [a,b]=traits
      const x=index.byOption.get(a),y=index.byOption.get(b)
      const tests:Group[]=[]
      if(x && y) tests.push(group('both','Both documented','sun','Both selected traits are documented for this listing.',r=>documented(r,a) && documented(r,b)))
      if(x) tests.push(group('a',x.label,'mint',x.help,any(a)))
      if(y) tests.push(group('b',y.label,'lilac',y.help,any(b)))
      if(a.startsWith('plan_') || b.startsWith('plan_')) tests.push(group('exclusion','Plan exclusion','rose','The listing explicitly excludes a selected product.',any('excluded_'+a.slice(5),'excluded_'+b.slice(5))))
      if(x && y) tests.push(group('jointLead','Both leads','ice','Both traits need verification.',r=>r.facts.has(a) && r.facts.has(b),true))
      if(x) tests.push(group('leadA','A · lead','mint','Possible match for the first trait. Verify with the office.',r=>r.facts.has(a),true))
      if(y) tests.push(group('leadB','B · lead','lilac','Possible match for the second trait. Verify with the office.',r=>r.facts.has(b),true))
      return [...tests,rest('No evidence here')]
    }
    case 'drive': return [group('office','Office','sky','Select a dot to use it as the work pin.',()=>true)]
  }
}
export interface Dot {row:Prospect;point:Point;bin:Bin;highlight:boolean}
export interface Breakdown {region:Region;counts:Map<string,number>;mapped:number;lit:number;ads:number}
export function inventory(index:Index,definitions:Group[],active:string,lens:Lens,ads:AdMap,filter?:(r:Prospect,area:Region)=>boolean) {
  const bins=definitions.map(b=>({...b,count:0}))
  const chosen=bins.find(b=>b.id===active)
  const available=new Map<string,number>()
  const byZip=new Map<string,Breakdown>(index.regions.map(region=>[region.zip,{region,counts:new Map(),mapped:0,lit:0,ads:0}]))
  const dots:Dot[]=[]
  let lit=0
  for(const row of index.rows) {
    const local=byZip.get(row.zip)
    if(!row.point || !local) continue
    const bin=bins.find(b=>b.test(row))!
    bin.count++
    const matches=chosen?bin.id===active:filter?true:lens==='hiring'?ads.has(row.id):lens==='compare'?['a','b','both'].includes(bin.id):bin.id!=='unknown'
    const eligible=!filter||filter(row,local.region)
    if(eligible)available.set(bin.id,(available.get(bin.id)||0)+1)
    const highlight=matches && eligible
    dots.push({row,point:row.point,bin,highlight})
    local.counts.set(bin.id,(local.counts.get(bin.id)||0)+1)
    local.mapped++
    if(highlight) {local.lit++;lit++}
    if(ads.has(row.id)) local.ads++
  }
  // Quiet points first. Keep every office in the hit list, including shared pins.
  dots.sort((a,b)=>Number(a.highlight)-Number(b.highlight) || b.bin.count-a.bin.count)
  return {bins,chosen,dots,byId:new Map(dots.map(d=>[d.row.id,d])),byZip,lit,filtered:!!filter,available}
}
export type Inventory=ReturnType<typeof inventory>
/** Only call out a local pattern with several observations. Scores choose a
 * description, never an investment ranking or a statistical significance test. */
export function standout(local:Breakdown,data:Inventory) {
  if(local.mapped<10 || data.chosen || data.dots.length<=local.mapped)return
  return data.bins.flatMap(bin=>{
    const n=local.counts.get(bin.id)||0
    if(bin.id==='unknown' || bin.ring || n<3)return []
    const here=n/local.mapped,elsewhere=(bin.count-n)/(data.dots.length-local.mapped)
    if(here-elsewhere<.08)return []
    return [{bin,n,here,elsewhere}]
  }).sort((a,b)=>(b.here-b.elsewhere)-(a.here-a.elsewhere))[0]
}
// Keep a visible distinction between a domain shared by several offices and
// evidence about who supports or owns a particular practice.
export function sharedSites(dots:Dot[]) {
  const sites=new Map<string,{domain:string;offices:Dot[]}>()
  const byId=new Map<string,{domain:string;offices:Dot[]}>()
  for(const dot of dots) {
    if(dot.row.shared<2)continue
    const url=safeWebsite(dot.row.office.website)
    if(!url)continue
    const domain=new URL(url).hostname.replace(/^www\./,'')
    const batch=sites.get(domain)??{domain,offices:[]}
    batch.offices.push(dot)
    sites.set(domain,batch)
  }
  for(const batch of sites.values()) {
    if(batch.offices.length<2)continue
    for(const dot of batch.offices)byId.set(dot.row.id,batch)
  }
  return byId
}
export function median(values:(number|undefined)[]) {
  const sorted=values.filter((v):v is number=>v!=null && Number.isFinite(v)).sort((a,b)=>a-b)
  return sorted.length?Math.round((sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2):undefined
}
export function reference(index:Index) {
  const places=index.regions.filter(r=>!r.market.postal && !!r.market.population)
  const robust=places.filter(r=>r.supplyFloor!=null)
  return {
    offices:median(places.map(r=>r.offices.length)),population:median(places.map(r=>r.market.population)),
    residents:median(robust.map(r=>r.market.residents)),income:median(places.map(r=>r.market.incomeAbove??r.market.income)),
    density:median(places.map(r=>r.density)),reach:index.typical,
  }
}
export type Reference=ReturnType<typeof reference>
export function reliableIncome(r:Region) {
  const m=r.market
  return m.incomeAbove ?? (m.income && m.incomeMargin!=null && m.incomeMargin<=m.income*.3?m.income:undefined)
}
export function balance(r:Region,ref:Reference) {
  const value=reliableIncome(r)
  if(!ref.income || !ref.residents || !value || r.supplyFloor==null || !r.market.residents) return
  if(r.market.incomeAbove && value<ref.income) return
  return (r.market.residents>=ref.residents?2:0)+(value>=ref.income?1:0)
}
export const categories=['Lower ratio · lower income','Lower ratio · higher income','Higher ratio · lower income','Higher ratio · higher income']
export const matrices=['#637cae','#ab89ed','#f5967f','#44d4af']
const competition={limits:[1500,2500,4000],colors:['#5541d2','#6294ff','#ffaf53','#fa5736'],labels:['<1.5k','2.5k','4k+']}
const pct=(a:number,b:number,c:number)=>({limits:[a,b,c],colors:['#5253c7','#658efd','#e792d3','#ed5064'],labels:['<'+a+'%',b+'%',c+'%+']})
export const ramps:Record<Exclude<Shade,PocketLayer|'none'|'balance'|'heat'|'flow'>,{limits:number[];colors:string[];labels:string[]}> = {
  supply:competition,reach:competition,
  under18:pct(15,21,28),over65:pct(10,16,23),bachelors:pct(20,40,65),owners:pct(35,60,80),newHomes:pct(.5,2,5),highIncome:pct(25,50,75),
  income:{limits:[60000,90000,125000],colors:['#5b61ac','#8477d3','#bf88cc','#ffd086'],labels:['<$60k','$90k','$125k+']},
  density:{limits:[1500,5000,10000],colors:['#266494','#328fbc','#1ccdab','#e0ee81'],labels:['<1.5k','5k','10k+/mi²']},
  evidence:{limits:[.25,.5,.75],colors:['#6e65a9','#6699cf','#47cabb','#c4ed99'],labels:['<25%','50%','75%+']},
  share:{limits:[.1,.25,.5],colors:['#4d5c9b','#8972ce','#ca6dab','#ffb465'],labels:['<10%','25%','50%+']},
}
export function shadeValue(local:Breakdown,shade:Shade,ref:Reference) {
  const r=local.region
  if(r.market.postal) return
  switch(shade) {
    case 'income':return reliableIncome(r)
    case 'supply':return r.supplyFloor==null?undefined:r.market.residents
    case 'balance':return balance(r,ref)
    case 'reach':return r.supplyFloor==null?undefined:r.radius?.ratio
    case 'density':return r.density
    case 'under18':case 'over65':case 'bachelors':case 'owners':case 'newHomes':case 'highIncome':return people[r.zip]?.[shade]
    case 'evidence':return r.offices.length>=5?r.stronger/r.offices.length:undefined
    case 'share':return local.mapped>=5?local.lit/local.mapped:undefined
  }
}
export function areaPaint(local:Breakdown,shade:Shade,ref:Reference) {
  const value=shadeValue(local,shade,ref)
  if(value==null || isLayer(shade) || shade==='none'||shade==='heat'||shade==='flow') return
  if(shade==='balance') return matrices[value]
  const ramp=ramps[shade]
  return ramp.colors[ramp.limits.filter(n=>value>=n).length]
}

export function marketRead(r:Region,ref:Reference) {
  const {residents,population,offices}=r.market
  if(!population || r.market.postal) return 'No comparable Census population here. A postal address alone cannot describe a market.'
  if(!offices) return 'No offices listed here. Check coverage and nearby towns before treating this as unmet need.'
  const nearby=r.radius?.ratio
  const few=!!ref.offices && offices<ref.offices
  const small=!!ref.population && population<ref.population
  if(r.gap) {
    const context=few && small?'Few offices also serve a smaller population. ':
      residents && ref.residents && residents<ref.residents?'There are fewer residents per listed office than typical here. ':
        residents && ref.residents?'A high local ratio alone can overstate the opportunity. ':''
    return context+r.gap
  }
  if(!residents || !ref.residents || !nearby || !ref.reach) return 'Check nearby supply before comparing this ZIP.'
  const high=residents>=ref.residents, broader=nearby>=ref.reach
  if(high && !broader) return 'The ZIP is above its benchmark. Within four miles, '+number(nearby)+' residents per office is below the '+number(ref.reach)+' regional midpoint. Check nearby supply.'
  if(!high && broader) return 'Offices cluster here. Within four miles there are '+number(nearby)+' residents per office, above the '+number(ref.reach)+' regional midpoint.'
  if(few && small && !high) return 'Few listings can be misleading. The population is small too, with fewer residents per office than typical even across ZIP lines.'
  if(high) return 'More residents per listed office here and within four miles ('+number(nearby)+'). Check capacity and missing listings before assuming unmet demand.'
  return 'More offices per resident than typical, even within four miles ('+number(nearby)+' residents per office). More places to approach can also mean more competition.'
}
export function incomeRead(r:Region,ref:Reference) {
  const {incomeMargin, incomeAbove}=r.market
  const value=reliableIncome(r)
  if(!value || !ref.income || (incomeAbove && value<ref.income)) return 'Household income is unavailable or too uncertain to compare.'
  if(!incomeAbove && incomeMargin && Math.abs(value-ref.income)<=incomeMargin) return 'The income estimate overlaps the regional ZIP median.'
  return 'Household income is '+(value>=ref.income?'above':'below')+' the '+income({income:ref.income})+' ZIP median. Patient mix and dentist pay remain unknown.'
}

// Rebuild the tour from the current edition. Prefer observations with a real
// denominator and geographic variety over a ranking of small, extreme ZIPs.
export function tour(inventory:Inventory,lens:Lens,shade:Shade,ref:Reference) {
  const eligible=[...inventory.byZip.values()].filter(s=>s.mapped && center(s.region.zip) && !s.region.market.postal)
  function weight(s:Breakdown) {
    if(inventory.chosen) return s.lit
    if(lens==='market') {
      const r=s.region
      if(r.gap || !r.market.residents || !ref.residents || !r.radius?.ratio || !ref.reach) return 0
      const contrast=Math.abs(Math.log(r.market.residents/ref.residents)-Math.log(r.radius.ratio/ref.reach))
      return shade==='balance'?contrast+Math.min(s.mapped,15)/30:shadeValue(s,shade,ref)??0
    }
    if(lens==='hiring') return s.ads
    if(lens==='compare') return (s.counts.get('both')||0)*100+s.lit+(s.counts.get('jointLead')||0)*.1
    if(lens==='fees') return (s.counts.get('overlap')||0)*10+s.lit
    if(lens==='team') return (s.counts.get('owner_associate')||0)*5+(s.counts.get('roster4')||0)*2+s.lit
    return (s.counts.size-1)*8+Math.sqrt(s.mapped)+(s.region.gap?0:16)
  }
  const sorted=eligible.map(s=>({s,score:weight(s)})).filter(v=>v.score>0).sort((a,b)=>b.score-a.score || a.s.region.zip.localeCompare(b.s.region.zip))
  const result:Region[]=[]
  for(const {s} of sorted) {
    if(result.every(r=>distanceMiles(center(r.zip)!,center(s.region.zip)!)>=4)) result.push(s.region)
    if(result.length===5) break
  }
  return result
}
