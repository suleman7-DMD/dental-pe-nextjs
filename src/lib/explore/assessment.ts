import {estimated} from '../directory/edition'
import {number} from '../directory/markets'
import type {Listing} from '../jobs/public'
import type {Prospect} from '../opportunities/evidence'
import {documented,type AdMap,type Dot,type Reference} from './model'
import {qty} from './insights'
import type {Measurement} from './study'
import {rangeText} from './footprint'

export function atOffice(row:Prospect,key:string) {
  const f=row.facts.get(key)
  return f?.kind==='documented' && f.scope==='office'
}
export const officeTag=(r:Prospect,tag:string)=>r.office.profile?.notes?.some(n=>n.scope==='office'&&n.tags.includes(tag))??false
export function paths(r:Prospect,ads:AdMap) {
  return atOffice(r,'partnership_path') || !!ads.get(r.id)?.some(({listing:{ad}})=>
    ad.ownership && ad.ownership!=='none' && !ad.conflicts?.includes('ownership'))
}
export function trainees(r:Prospect,ads:AdMap) {
  return !!ads.get(r.id)?.some(({listing:{ad}})=>ad.newGrads==='yes'&&!ad.conflicts?.includes('graduates'))
}
export function mentorship(r:Prospect,ads:AdMap) {
  return atOffice(r,'mentorship') || !!ads.get(r.id)?.some(({listing:{ad}})=>
    ad.clinical?.mentorship && ad.clinical.mentorship!=='none' && !ad.conflicts?.includes('mentorship'))
}
export const formatCount=(n:number|null|undefined)=>n==null?'—':number(Math.round(n))
export const pct=(v:number|null|undefined)=>v==null?'—':v.toFixed(1)+'%'
export function medianPay(m:Measurement) {
  const income=m.demand.medianIncome
  return income?'$'+formatCount(income.value)+(income.topCoded?'+':''):'—'
}
export function adDate(listing:Listing) {
  const {posted,lastVerified}=listing.ad
  const checked=lastVerified??listing.observedAt?.slice(0,10)
  return (posted?'Posted '+posted:'Posting date unknown')+(checked?' · Checked '+checked:'')
}
export function evidence(dots:Dot[],ads:AdMap) {
  const pick=(test:(r:Prospect)=>unknown)=>dots.filter(d=>test(d.row))
  const roster=pick(r=>r.names>0)
  const names=roster.reduce((n,d)=>n+d.row.names,0)
  const office=(...keys:string[])=>pick(r=>keys.some(k=>atOffice(r,k)))
  const jobs=pick(r=>ads.has(r.id))
  const buy=pick(r=>paths(r,ads))
  const dso=office('dso')
  const independent=office('independent')
  const expansion=pick(r=>officeTag(r,'opened')||officeTag(r,'permit'))
  return {
    jobs,buy,independent,dso,expansion,roster,names,
    estimated:pick(r=>estimated(r.office)),strong:pick(r=>r.strong),teams:office('multi_dentist'),
    mixed:pick(r=>officeTag(r,'multispecialty')),extended:office('saturday','sunday','evening'),
    evening:office('evening'),weekend:office('saturday','sunday'),owners:office('dentist_owned','private','family_owned'),
    network:office('network'),ppo:office('ppo'),medicaid:office('adult_medicaid','kids_medicaid'),
    membership:office('membership'),rooms:office('operatories'),volume:office('workload'),
    mentors:pick(r=>mentorship(r,ads)),grad:pick(r=>trainees(r,ads)),transitions:office('transition'),
    programs:pick(r=>r.facts.get('partnership_path')?.kind==='lead'),
    training:pick(r=>r.facts.get('mentorship')?.kind==='lead'),careers:pick(r=>documented(r,'jobs')),
    matches:dots.filter(d=>d.highlight),
    both:buy.filter(d=>ads.has(d.row.id)),
    listed:jobs.flatMap(d=>ads.get(d.row.id)??[]),
  }
}
export type Evidence=ReturnType<typeof evidence>

// The user sets the assumption. This is a stress test against the unadjusted
// office count, never a provider count, ownership inference or ranking input.
export function capacityTest(m:Measurement,f:Evidence,extra:number) {
  const added=f.names-f.roster.length
  if(m.ratio==null || added<=0 || !Number.isFinite(extra) || extra<0 || extra>1)return
  const units=m.dots.length+extra*added
  return {units,added,ratio:Math.round(m.demand.population!/units)}
}

export function interpret(m:Measurement,f:Evidence,bench:Reference,rings:Measurement[]) {
  const {ratio,gap,fragile,dots,density,other,demand:d,study:{range}}=m
  const count=dots.length
  const wide=rings.find(v=>v.study.range.unit==='mi'&&v.study.range.value===5)
  const zip=m.study.site.zip
  const four=rings.find(v=>v.study.range.value===4)
  const typical=bench.reach
  const lead=f.estimated.length>count*.2?'Many pins are approximate. Check addresses near the edge.':
    f.mixed.length?'Confirm which specialists take patients here and how often they work.':
    'Verify appointment waits, accepting plans and open chair time.'
  const shift=wide?.ratio && four?.ratio && !wide.fragile && !four.fragile && wide.ratio<four.ratio*.75
  const cross=other.length>count*.5&&zip
  const reference=range.unit==='mi'&&range.value===4?typical:undefined
  const pay=d.medianIncome?.value
  const base=reference?'The four-mile midpoint is '+number(reference)+' residents per office. ':''
  if(gap || ratio==null)return {title:'Limited comparison',message:gap,check:'Use a smaller area or examine the individual pins.'}
  if(density!=null && density<900 && range.unit==='mi')return {
    title:'Few offices, thin residential base',
    message:'Only '+number(density)+' residents per square mile of circle. Water or open land can make a site look less competitive.',
    check:'Look for occupied housing, daytime traffic and nearby commercial centers.'}
  if(range.unit==='min') {
    const next=rings.find(v=>v.study.range.value===range.value+5)
    if(next?.ratio && next.ratio<ratio*.73)return {
      title:'Five more minutes change the picture',
      message:'The '+next.study.range.value+'-minute area adds '+qty(next.dots.length-count,'office')+'. The ratio falls to '+number(next.ratio)+' residents per office.',
      check:fragile?'This small sample is sensitive. Check which routes patients actually take.':'Check whether patients already travel those roads for work or shopping.'}
  }
  if(fragile)return {title:'Sensitive to one more office',
    message:qty(count,'office')+' in this area. With one more, the ratio would be '+formatCount(d.population!/(count+1))+'.',
    check:'Widen the boundary before drawing conclusions.'}
  if(shift && (range.unit==='mi' && (range.value===4||range.value===5)))return {
    title:'A sharp change at five miles',
    message:'The next mile adds '+qty(wide!.dots.length-four!.dots.length,'office')+'. Residents per office fall from '+number(four!.ratio!)+' to '+number(wide!.ratio!)+'.',
    check:'Trace the main roads. Patients may already pass those offices on the way to work.'}
  const jobs=d.employment
  if(jobs.balance&&jobs.balance>=2&&jobs.work>=25000&&(!reference||ratio<reference))return {
    title:'Residents tell only part of the story',
    message:number(jobs.work)+' primary jobs were based here in 2024, '+jobs.balance.toFixed(1)+'× the jobs held by residents.',
    check:'Check employer benefits and on-site attendance before assuming saturation.'}
  if(jobs.balance&&jobs.balance<.5&&jobs.resident>=10000&&reference&&ratio>reference*1.15)return {
    title:'Strong residential base, fewer workplaces',
    message:'Residents held '+number(jobs.resident)+' primary jobs in 2024, with only '+number(jobs.work)+' jobs based locally.',
    check:'Ask whether patients get care closer to work. Test evening and Saturday demand.'}
  if(reference && m.adjusted && m.adjusted>reference*1.15) {
    const strong=pay!=null && bench.income && pay>bench.income*1.1
    return {title:strong?'Higher incomes with fewer offices':'More residents per office',
      message:base+'Allow for one missing practice and subtract the survey margin. This point still has '+number(m.adjusted)+' per office.',
      check:pay!=null && bench.income && pay<bench.income*.85?'Lower median income makes network access and patient fees especially important.':lead}
  }
  if(cross)return {title:'Look across ZIP lines',
    message:number(other.length)+' of '+count+' mapped offices have a mailing ZIP outside '+zip+'. '+base,
    check:'Check which of those routes cross a highway, river or rail line.'}
  if(reference && ratio<reference*.8)return {title:'A cluster of potential employers',
    message:base+'Here the ratio is '+Math.round((1-ratio/reference)*100)+'% lower. '+qty(f.roster.length,'practice')+' with local roster evidence.',
    check:'Compare schedules and team size before buying nearby.'}
  if(f.both.length)return {title:'An ad and an equity path overlap',
    message:qty(f.both.length,'office')+' with both signals. A posting may be undated or describe a different position.',
    check:'Ask whether this role qualifies and request the buy-in timeline.'}
  const why=range.unit==='min'?
    range.direction==='both'?'Both directions meet the selected time. Peak traffic and street access can narrow this area.':
    range.direction==='to'?'The area follows roads toward the practice. Check both ways to see how many patients could return as easily.':
    'The boundary follows roads from the pin. Test the inbound drive to estimate patient access.':
    d.under18Pct!=null && d.under18Pct>25?'More than a quarter of residents are under 18. Check family scheduling and pediatric referrals.':
      'Check the scale chart for a shift as you widen the search.'
  return {title:rangeText(range)+' around this point',message:base+why,check:lead}
}
