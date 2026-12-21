import {income,number} from '../directory/markets'
import type {Prospect} from '../opportunities/evidence'
import type {Index,Region} from '../opportunities/recommend'
import {center,distanceMiles,radiusMiles} from '../opportunities/geography'
import {documented,median,reliableIncome,standout,type AdMap,type Breakdown,type Inventory,type Lens,type Reference} from './model'
import {people} from './geography'

export const qty=(n:number,noun:string,plural=noun+'s')=>number(n)+' '+(n===1?noun:plural)
export const compact=(n:number)=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:n>=1e6?2:1}).format(n)
export const shortName=(r:Region)=>r.name.split(' / ')[0]
export const equity=(r:Prospect)=>documented(r,'partnership_path')
const hasGrad=(row:Prospect,ads:AdMap)=>ads.get(row.id)?.some(a=>a.listing.ad.newGrads==='yes')
export function overview(index:Index,ads:AdMap) {
  const areas=index.regions.filter(r=>!r.market.postal && r.market.population)
  const mapped=index.rows.filter(r=>r.point)
  const adsHere=mapped.flatMap(r=>ads.get(r.id)??[])
  return {areas:areas.length,population:areas.reduce((s,r)=>s+r.market.population!,0),
    ads:adsHere.length,grad:adsHere.filter(p=>p.listing.ad.newGrads==='yes').length,
    nearby:mapped.filter(p=>index.byZip.get(p.zip)?.market.nearby).reduce((n,p)=>n+(ads.get(p.id)?.length??0),0),
    paths:mapped.filter(equity).length,programs:mapped.filter(r=>r.facts.get('partnership_path')?.kind==='lead').length,
    listed:index.rows.length,mapped:mapped.length,
    officesWithAds:mapped.filter(r=>ads.has(r.id)).length}
}

export type Pattern='bothHigh'|'bothLow'|'inflow'|'outflow'|'typical'|'small'|'limited'
// Use separate, like-for-like ZIP and four-mile baselines. Do not upgrade a
// sparse ZIP to a signal based on a large point estimate. For high ratios,
// subtract sampling margins and allow one more office at both spatial scales.
export function pattern(r:Region,ref:Reference):Pattern {
  const m=r.market,rr=r.radius
  if(!ref.reach || !ref.residents || !m.residents || m.postal || !m.population)return 'limited'
  if(r.gap || r.supplyFloor==null || !rr?.ratio || rr.coverage<.95) {
    if(m.offices<(ref.offices??0) && m.population<(ref.population??0))return 'small'
    return 'limited'
  }
  const local=m.residents/ref.residents,nearby=rr.ratio/ref.reach
  if(local<.9 && nearby>1.1)return 'inflow'
  if(local>1.1 && nearby<.9)return 'outflow'
  if(r.supplyFloor>1.1*Math.max(ref.reach,ref.residents))return 'bothHigh'
  if(local<.9 && nearby<.9 && (m.residents+(m.residentMargin??0))<ref.residents &&
    (rr.population+rr.margin)/rr.supply<ref.reach)return 'bothLow'
  return 'typical'
}
export function incomePosition(r:Region,ref:Reference) {
  const n=reliableIncome(r)
  if(!n || !ref.income)return
  if(r.market.incomeAbove)return n>ref.income?'higher':undefined
  const margin=r.market.incomeMargin??0
  return n-margin>ref.income?'higher':n+margin<ref.income?'lower':'similar'
}
export type Read={headline:string;why:string;next:string}
export function readMarket(r:Region,ref:Reference):Read {
  const m=r.market,near=r.radius
  const where=pattern(r,ref),pay=incomePosition(r,ref)
  const prices=pay==='lower'?'Income is below the typical ZIP. Check plan access and fees.':
    pay==='higher'?'Income is above the typical ZIP. Check wait times and new-patient capacity.':
      'Check wait times and whether offices take new patients.'
  const surrounding=near?.ratio && near.coverage>=.95?number(near.ratio):'—'
  const pair=number(m.residents)+' here and '+surrounding+' within four miles'
  if(!m.population || m.postal)return {headline:'No population estimate',why:'A postal address alone can’t describe a market.',next:'Try a neighboring residential ZIP.'}
  if(!m.offices)return {headline:'No listed offices',why:qty(m.population,'resident')+' live here. There is no local ratio without a listed office.',next:'Check neighboring offices and missing listings.'}
  if(where==='small')return {headline:'Few offices, fewer residents',why:qty(m.offices,'office')+' for '+number(m.population)+' residents.'+
    (m.residents && ref.residents && m.residents<ref.residents?' That’s fewer residents per office than usual.':' A single missing office could change the picture.'),
    next:pay==='lower'?'Lower household income makes fees and insurance mix worth checking.':'Check nearby supply before reading this as a gap.'}
  if(where==='limited') {
    const short=m.population<5000?'Commuters and visitors can matter more than the small resident base.':m.offices<5 || r.stronger<3?
      'A few unverified offices could change the picture.':m.residents && ref.residents?
        'This ZIP has '+(m.residents>ref.residents?'more':'fewer')+' residents per office than the regional midpoint.':'There is no reliable benchmark here.'
    return {headline:'Limited comparison',why:r.gap||'We need more comparable areas.',next:short}
  }
  if(where==='inflow')return {headline:'Look beyond this cluster',why:'Offices cluster inside the ZIP. Residents per office rise from '+number(m.residents)+' to '+surrounding+' within four miles.',next:'Check where patients travel from before ruling it out.'}
  if(where==='outflow')return {headline:'Nearby offices close the gap',why:'The ratio drops from '+number(m.residents)+' here to '+surrounding+' across four miles, below the regional midpoint.',next:'Nearby practices may already serve these residents.'}
  const vs=(value:number,base:number)=>Math.abs(Math.round((value/base-1)*100))+'%'
  if(where==='bothHigh')return {headline:'More residents per office',why:'The ratio is '+(m.residents!/ref.residents!).toFixed(1)+'× the typical ZIP and '+(near!.ratio!/ref.reach!).toFixed(1)+'× the four-mile midpoint.',next:prices}
  if(where==='bothLow')return {headline:'Offices cluster here',why:'Residents per office run '+vs(m.residents!,ref.residents!)+' below typical here and '+vs(near!.ratio!,ref.reach!)+' below within four miles.',next:'More practices to approach for work. Check competition closely before buying.'}
  if(m.residents && ref.residents && m.residents>ref.residents*1.25) {
    const regional=near?.ratio && ref.reach && near.ratio<ref.reach*1.1
    return {headline:regional?'Nearby supply matters':'A less certain gap',
      why:regional?'The ZIP looks thinly served. The wider ratio falls to '+surrounding+', close to the regional midpoint.':
        'Both ratios look high. Missing offices or population uncertainty could narrow that gap.',next:prices}
  }
  if(m.residents && ref.residents && m.residents<ref.residents*.75 && near?.ratio && ref.reach && near.ratio>=ref.reach*.9)
    return {headline:'A local concentration',why:'Offices are dense here. Across four miles the ratio rises to '+surrounding+', closer to the regional midpoint.',next:prices}
  return {headline:'Mixed competition',why:'Residents per office sit at '+pair+'. Check the patient base beyond ZIP lines.',next:prices}
}

export type AreaSignal={
  local:Breakdown;ads:number;grad:number;paths:number;both:number;careers:number;roles:number
  undatedPath:boolean;programs:number;owners:number;mentors:number;match:Pattern;read:Read
}
export function signal(local:Breakdown,ads:AdMap,ref:Reference):AreaSignal {
  const r=local.region
  const rows=r.offices.filter(o=>o.point)
  const count=(fn:(p:Prospect)=>unknown)=>rows.filter(fn).length
  return {local,ads:rows.reduce((n,p)=>n+(ads.get(p.id)?.length??0),0),
    undatedPath:rows.some(p=>equity(p)&&ads.get(p.id)?.some(a=>!a.listing.ad.posted)),
    grad:count(p=>hasGrad(p,ads)),paths:count(equity),both:count(p=>equity(p)&&ads.has(p.id)),
    careers:count(p=>documented(p,'jobs')),roles:count(p=>documented(p,'dentist_role')),
    programs:count(p=>p.facts.get('partnership_path')?.kind==='lead'),
    owners:count(p=>['dentist_owned','independent','private','family_owned'].some(k=>documented(p,k))),
    mentors:count(p=>documented(p,'mentorship')),match:pattern(r,ref),read:readMarket(r,ref)}
}
export function message(s:AreaSignal,lens:Lens,data:Inventory,jobNote:string) {
  const {local:l}=s, r=l.region
  if(data.chosen || data.filtered)return l.lit?number(l.lit)+' of '+number(l.mapped)+' offices here match your selection. The comparison still counts every office.':'No matching dots here. The office count includes the full directory.'
  if(lens==='hiring' && jobNote)return jobNote
  if((lens==='overview'||lens==='ownership'||lens==='hiring') && s.both && !jobNote)
    return qty(s.both,'office')+(s.both===1?' has':' have')+' a checked ad and mention'+(s.both===1?'s':'')+' a possible buy-in. Ask about eligibility and timing.'
  if(lens==='ownership'||lens==='overview' && s.paths) {
    if(s.paths)return qty(s.paths,'office')+(s.paths===1?' mentions':' mention')+' a possible buy-in. Confirm the timeline and terms.'
    if(s.programs)return qty(s.programs,'office')+' tied to a group partnership program. Check whether this location participates.'
    return s.owners?qty(s.owners,'practice')+' with private or owner statements. Ask about who controls the practice and any succession plans.':'No direct buy-in mention here. Check team structure and succession plans with the practice.'
  }
  if(lens==='hiring'||lens==='overview' && s.ads && !jobNote) {
    if(s.ads)return qty(s.ads,'checked ad')+' at '+qty(l.ads,'office')+'. '+(s.grad?qty(s.grad,'office')+(s.grad===1?' welcomes':' welcome')+' new graduates.':'Confirm availability and graduate eligibility.')
    return 'No checked ads matched. '+(s.careers?qty(s.careers,'office')+' with a careers page to check.':s.roles?qty(s.roles,'dated role mention')+' to follow up.':'Try nearby offices or contact practices directly.')
  }
  if(lens==='compare')return qty(l.counts.get('both')||0,'office')+' with both traits. '+number((l.counts.get('a')||0)+(l.counts.get('b')||0))+' with one documented.'
  const outlier=standout(l,data)
  if(outlier && !['market','overview','drive'].includes(lens))return outlier.bin.label+' accounts for '+outlier.n+' of '+l.mapped+' dots ('+Math.round(100*outlier.here)+'% here vs '+Math.round(100*outlier.elsewhere)+'% elsewhere).'
  if(lens==='team' || lens==='fees'||lens==='access')return number(l.lit)+' of '+l.mapped+' offices have a '+(lens==='team'?'team or roster signal':lens==='fees'?'payment policy in this view':'schedule or service in this view')+'.'
  if(lens==='practice')return qty(r.offices.filter(o=>o.shared>1).length,'office')+' with a website shared across buildings. Check affiliations individually.'
  return s.read.next
}
export function signals(data:Inventory,ads:AdMap,ref:Reference) {
  return new Map([...data.byZip].map(([zip,l])=>[zip,signal(l,ads,ref)]))
}
/** Follow the specific observation in the guide to the offices behind it.
 * Never join a job at one address to a buy-in mention at another. */
export function suggestedOffices(s:AreaSignal,lens:Lens,data:Inventory,ads:AdMap) {
  const dots=s.local.region.offices.flatMap(o=>data.byId.get(o.id)??[])
  const ad=(d:typeof dots[number])=>ads.has(d.row.id)
  if(data.chosen||data.filtered)return dots.filter(d=>d.highlight)
  if(!['overview','ownership','hiring'].includes(lens))return []
  if(s.both)return dots.filter(d=>ad(d)&&equity(d.row))
  if(lens==='hiring')return dots.filter(ad)
  if(s.paths)return dots.filter(d=>equity(d.row))
  if(lens==='ownership')return dots.filter(d=>d.row.facts.get('partnership_path')?.kind==='lead')
  return dots.filter(ad)
}
/** Match the geographic denominator exactly. A nearby office can cross
 * ZIP lines, and a distant office with the same ZIP can fall outside. */
export function neighborhood(r:Region,data:Inventory,ads:AdMap) {
  const anchor=center(r.zip)
  if(!anchor || !r.radius?.ratio || r.market.postal)return
  const dots=data.dots.filter(d=>distanceMiles(d.point,anchor)<=radiusMiles)
  if(dots.length!==r.radius.supply)return
  const other=dots.filter(d=>d.row.zip!==r.zip)
  return {
    dots,other:other.length,zips:new Set(other.map(d=>d.row.zip)).size,
    jobs:dots.filter(d=>ads.has(d.row.id)),paths:dots.filter(d=>equity(d.row)),
    matches:dots.filter(d=>d.highlight),
  }
}
export type Kind='buy'|'work'|'space'|'cluster'|'shift'|'mix'
export type Story={kind:Kind;area:Region;title:string;why:string;weight:number;context:string}
export const storyLabels={buy:'Ownership',work:'Hiring',space:'Less competition',cluster:'Office clusters',shift:'Across ZIPs',mix:'Practice patterns'}
export function stories(data:Inventory,stats:Map<string,AreaSignal>,ref:Reference,lens:Lens) {
  const all:Story[]=[]
  const subset=data.filtered || data.chosen
  for(const s of stats.values()) {
    const l=s.local,r=l.region,m=r.market
    if(!center(r.zip)||m.postal||!l.mapped)continue
    const add=(kind:Kind,title:string,why:string,weight:number)=>{
      const context=kind==='buy'?(s.both?s.both===1&&s.undatedPath?'1 with an undated ad':s.both+' with a checked ad':'Ask about equity terms'):
        kind==='work'?(s.grad?s.grad+(s.grad===1?' welcomes':' welcome')+' new grads':'Confirm availability'):
        kind==='cluster'?number(m.residents)+' residents / office':
        kind==='space' && r.radius?.ratio && ref.reach?(r.radius.ratio/ref.reach).toFixed(1)+'× typical'+(reliableIncome(r)?' · $'+Math.round(reliableIncome(r)!/1000)+'k'+(m.incomeAbove?'+':'')+' income':' · 4 miles'):
        kind==='shift'?'ZIP vs 4 mi · per office':qty(m.offices,'office')+' in ZIP'
      all.push({kind,area:r,title,why,weight,context})
    }
    if(subset) {
      if(l.lit)add('mix',qty(l.lit,'match','matches'),number(l.lit)+' of '+l.mapped+' mapped offices match your selection.',l.lit)
      continue
    }
    if(s.paths)add('buy',qty(s.paths,'buy-in mention'),s.both?qty(s.both,'office')+' with both a checked ad and a possible path to equity.':'A practice mentions a path to equity. Check availability and terms.',s.paths*10+s.both)
    if(s.ads)add('work',qty(s.ads,'job ad'),qty(l.ads,'office')+' with ads. '+(s.grad?qty(s.grad,'office')+(s.grad>1?' welcome':' welcomes')+' new graduates.':'Confirm eligibility with the office.'),l.ads*100+s.grad*8+s.ads+(r.supplyFloor??0)/1000)
    if(s.match==='bothHigh' && r.radius?.ratio) {
      const extra=incomePosition(r,ref)==='higher'
      const across=qty(r.radius.supply,'office')+' and about '+qty(r.radius.population,'resident')+' in the circle. '
      add('space',number(r.radius.ratio)+' residents / office',across+(extra?income(m)+' median household income in the ZIP.':s.read.next),(r.supplyFloor??0)+(extra?2500:0))
    }
    if(s.match==='bothLow')add('cluster',qty(m.offices,'office'),s.read.why,m.offices)
    if((s.match==='inflow'||s.match==='outflow')&&m.residents&&r.radius?.ratio)
      add('shift',number(m.residents)+' → '+number(r.radius.ratio),s.read.why,Math.abs(Math.log(m.residents/r.radius.ratio)))
    const pattern=standout(l,data)
    if(lens==='compare' && l.lit)add('mix',qty(l.lit,'match','matches'),qty(l.counts.get('both')||0,'office')+' with both traits documented.',(l.counts.get('both')||0)*100+l.lit)
    else if(pattern && ['practice','team','fees','access'].includes(lens))
      add('mix',qty(pattern.n,'office'),pattern.bin.label+' · '+Math.round(100*pattern.here)+'% here vs '+Math.round(100*pattern.elsewhere)+'% elsewhere.',(pattern.here-pattern.elsewhere)*Math.sqrt(l.mapped))
  }
  return all.sort((a,b)=>b.weight-a.weight||a.area.zip.localeCompare(b.area.zip))
}
export function featured(stories:Story[],lens:Lens,limit=4) {
  const kinds:Kind[]=lens==='hiring'?['work']:lens==='ownership'?['buy','space']:lens==='market'?['shift','space','cluster']:
    lens==='overview'?['buy','work','space','cluster']:['mix']
  const result:Story[]=[]
  const list=stories.filter(t=>t.kind==='mix'||kinds.includes(t.kind))
  function add(t:Story) {
    if(result.length<limit && result.every(x=>x.area.name!==t.area.name && distanceMiles(center(x.area.zip)!,center(t.area.zip)!)>=6))result.push(t)
  }
  for(const k of kinds)for(const s of list)if(k===s.kind){
    const n=result.length;add(s);if(result.length>n)break
  }
  for(const t of list)add(t)
  return result
}

export function compareText(r:Region,other:Region) {
  const a=r.market,b=other.market
  const who=shortName(r)===shortName(other)?r.zip:shortName(r)
  if(a.zip===b.zip)return 'Keep '+shortName(other)+' as your reference. Select another ZIP below or on the map.'
  if(r.gap||other.gap||!a.residents||!b.residents)return 'At least one area has limited coverage. Compare local counts with care.'
  const change=Math.round((a.residents/b.residents-1)*100)
  const dif=(reliableIncome(r)??0)-(reliableIncome(other)??0)
  const financial=reliableIncome(r) && reliableIncome(other) && !a.incomeAbove && !b.incomeAbove && Math.abs(dif)>Math.hypot(a.incomeMargin??0,b.incomeMargin??0)?
    ' Median household income is $'+number(Math.abs(dif))+(dif>0?' higher.':' lower.'):''
  return who+' has '+(change===0?'about the same number of residents per office as ':Math.abs(change)+'% '+(change>0?'more':'fewer')+' residents per office than ')+(shortName(r)===shortName(other)?other.zip:shortName(other))+'.'+financial
}
export const benchmarks=(index:Index)=>{
  const contexts=index.regions.flatMap(r=>!r.market.postal&&people[r.zip]?[people[r.zip]]:[])
  return Object.fromEntries((['under18','over65','bachelors','owners','newHomes','highIncome','households'] as const)
    .map(k=>{
      const n=median(contexts.map(c=>c[k]==null?undefined:c[k]*10))
      return [k,n==null?undefined:n/10]
    }))
}
