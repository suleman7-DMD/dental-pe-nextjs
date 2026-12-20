import {center,distanceMiles} from '../opportunities/geography'
import {minutesSpare,type Fit,type Preferences,type Search} from '../opportunities/recommend'
import type {Shortlist} from '../directory/shortlist'
import type {Job} from './contract'
import {support,type Support} from './corroboration'
import {isGuarantee,mentor,money} from './facts'
import {dayMs,hiring,liveStatus,type Activity,type Ad,type Pair} from './public'

export const periods=[1,7,30,90,0] as const
export type Period=typeof periods[number]
export const filters={
  class2027:'Class of 2027',grads:'New grads',mentorship:'Mentorship',site:'On-site mentor',
  full:'Full-time',part:'Part-time',contract:'Contract',weekdays:'Weekdays only',guarantee:'Daily guarantee',
  ownership:'Ownership path',paid:'Paid path to ownership',recent:'Posted in 7 days',changed:'Recently changed',
  confirmed:'Confirmed open',saved:'Saved offices',uncontacted:'Not yet contacted',
}
export type Flag=keyof typeof filters
export const practices={all:'Any practice',private:'Private practice',independent:'Independent',affiliated:'Group or DSO',dso:'DSO support',dentist_group:'Dentist-owned group',fqhc:'FQHC or look-alike'}
export const sorts={match:'Best match',posted:'Newest posting',updated:'Last change',class2027:'Class of 2027 first',mentor:'Mentorship first',
  commute:'Shortest round trip',distance:'Nearest first',pay:'Highest minimum'}
export const reasons={
  graduate:'Class of 2027 named',grads:'New grads welcome',mentor:'Mentorship',commute:'5+ minutes to spare',
  pay:'Pay structure disclosed',volume:'Patient flow reported',development:'Clinical development',growth:'Ownership path',
}
export type Weights=Record<keyof typeof reasons,number>
export type PayUnit=NonNullable<NonNullable<Job['compensation']>['advertised']>['unit']
export type Settings={
  flags:Flag[];period:Period;practice:keyof typeof practices;sort:keyof typeof sorts
  radius:number;centerZip:string;minimum:number;unit:PayUnit;basis:'advertised'|'guaranteed';weights:Weights;context:boolean
}
export const defaultSettings:Settings={flags:[],period:1,practice:'all',sort:'match',radius:0,centerZip:'',minimum:0,unit:'day',basis:'advertised',
  weights:{graduate:3,grads:1,mentor:2,commute:2,pay:1,volume:1,development:1,growth:1},context:false}
export const localKey='chi-public-job-preferences-v1'
export const chooseFlag=(state:Settings,id:Flag)=>state.flags.includes(id)?state.flags.filter(f=>f!==id):[...state.flags,id]
export function readSettings(text:string|null):Settings {
  let s:Partial<Settings>
  try {s=JSON.parse(text || '{}') || {}} catch {return defaultSettings}
  const weights={...defaultSettings.weights}
  for(const k of Object.keys(reasons) as (keyof Weights)[]) {
    const n=s.weights?.[k]
    if(n!==undefined && [0,1,2,3].includes(n)) weights[k]=n
  }
  return {
    weights,flags:Array.isArray(s.flags)?[...new Set(s.flags.filter(k=>typeof k==='string' && Object.hasOwn(filters,k)))]:[],
    period:s.period!=null && periods.includes(s.period)?s.period:1,context:s.context===true,
    practice:typeof s.practice==='string' && Object.hasOwn(practices,s.practice)?s.practice:'all',
    sort:typeof s.sort==='string' && Object.hasOwn(sorts,s.sort)?s.sort:'match',
    radius:typeof s.radius==='number' && s.radius>0 && s.radius<=100?s.radius:0,
    centerZip:typeof s.centerZip==='string' && /^6\d{4}$/.test(s.centerZip) && center(s.centerZip)?s.centerZip:'',
    minimum:typeof s.minimum==='number' && s.minimum>0 && s.minimum<=2_000_000?s.minimum:0,
    unit:s.unit && ['hour','day','week','month','year'].includes(s.unit)?s.unit:'day',
    basis:s.basis==='guaranteed'?'guaranteed':'advertised',
  }
}
const central=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'})
export function calendar(timestamp:string|number) {
  if(typeof timestamp==='string' && timestamp.length===10) return timestamp
  const pieces=Object.fromEntries(central.formatToParts(new Date(timestamp)).map(p=>[p.type,p.value]))
  return pieces.year+'-'+pieces.month+'-'+pieces.day
}
export function elapsed(from:string|number,to:string|number) {
  return Math.round((Date.parse(calendar(to))-Date.parse(calendar(from)))/dayMs)
}
export const within=(date:string|null,period:Period,now:number)=>!!date && elapsed(date,now)>=0 && (!period || elapsed(date,now)<period)
export const needsCheck=(e:Activity)=>e.kind==='missing'||e.kind==='inaccessible'||e.kind==='expired'||e.kind==='confirmed_closed'
export const newlyListed=(e:Activity)=>e.kind==='posted'||e.kind==='found'||e.kind==='reposted'||e.kind==='reopened'
export const hasMentor=(a:Ad,s:Support)=>mentor(a)||s.mentoring
export const pathMentioned=(a:Ad,s:Support)=>!!(a.ownership && a.ownership!=='none')||s.growth
export const grad=(a:Ad)=>a.timing==='class2027'
export const tracked=(a:Ad)=>a.newGrads==='yes'
export const guarantee=(a:Ad,s:Support)=>{
  const g=a.compensation?.guarantee
  return !!((g?.unit==='day' && isGuarantee(g)) || s.guarantee)
}
export function payFloor(a:Ad,s:Settings) {
  const advertised=a.compensation?.advertised,guarantee=a.compensation?.guarantee
  if(s.basis==='advertised') return advertised?.unit===s.unit?advertised.min:undefined
  if(guarantee?.unit===s.unit && isGuarantee(guarantee)) return guarantee.amount
}
export const minimumLabel=(s:Settings)=>(s.basis==='advertised'?'Advertised':'Guaranteed')+' ≥ '+money(s.minimum)+'/'+s.unit
export function scoreJob(a:Ad,e:Support,fit:Fit,prefs:Preferences,weights:Weights) {
  const c=a.clinical,p=a.compensation
  const evidence:Record<keyof Weights,boolean>={
    graduate:grad(a),grads:tracked(a),mentor:hasMentor(a,e),commute:!!prefs.home && (minutesSpare(fit.drive,prefs)??-1)>=5,
    pay:!!(p?.advertised || p?.guarantee || p?.variable),volume:!!(c?.patients||c?.newPatientsPerMonth||e.volume),
    development:!!(p?.ceAllowance || p?.benefits?.includes('ce') || c?.procedures?.length || c?.technology?.length),
    growth:pathMentioned(a,e),
  }
  const points=(Object.keys(reasons) as (keyof Weights)[]).filter(k=>weights[k] && evidence[k])
    .map(k=>({label:reasons[k],weight:weights[k]}))
  // A preferred directory criterion can add a point. Unknowns have no
  // negative weight. Requirements and avoid rules are enforced upstream.
  for(const fact of fit.hits) points.push({label:fact.label+(fact.kind==='lead'?' (lead)':''),weight:1})
  return {points,score:points.reduce((n,p)=>n+p.weight,0)}
}
export type Match=Pair & {
  fit:Fit; info:Support; miles?:number; seconds?:number; fresh:boolean; ad:Ad;score:number
  points:{label:string;weight:number}[]; pay?:number; flags:Record<Flag,boolean>
}
type Personal=Pick<Shortlist,'ids'|'stages'>
function match(pair:Pair,fit:Fit,p:Preferences,s:Settings,book:Personal,now:number,stale:boolean):Match {
  const {listing,office}=pair,a=listing.ad, info=support(a,office)
  const origin=center(s.centerZip||p.home)
  const miles=origin && fit.row.point?distanceMiles(origin,fit.row.point):undefined
  const d=fit.drive
  const seconds=d && d[0]!=null && d[1]!=null?d[0]+d[1]:undefined
  const flags:Record<Flag,boolean>={
    class2027:grad(a),grads:tracked(a),mentorship:hasMentor(a,info),site:a.clinical?.mentorship==='on_site',
    full:['full','either'].includes(a.schedule),part:['part','either'].includes(a.schedule),
    contract:a.schedule==='contract'||a.employment==='contractor',weekdays:!!a.days?.length && a.days.every(d=>d!=='Sat' && d!=='Sun') && !a.saturdaysPerMonth,
    guarantee:guarantee(a,info),ownership:pathMentioned(a,info),paid:a.ownership==='paid_associate_to_owner',
    recent:within(a.posted,7,now),changed:within(listing.lastMaterialAt,s.period,now),
    confirmed:a.status==='confirmed_open',saved:book.ids.has(a.office),uncontacted:!book.stages[a.office]||book.stages[a.office]==='interested',
  }
  return {...pair,fit,info,miles,seconds,flags,pay:payFloor(a,s),fresh:!stale && hiring(listing,now),ad:a,...scoreJob(a,info,fit,p,s.weights)}
}
function isPractice(fit:Fit,k:Settings['practice'],group?:Ad['employerGroup']) {
  if(k==='all') return true
  const has=(name:string)=>fit.row.facts.get(name)?.kind==='documented'
  if(k==='affiliated') return has('affiliated') || has('dso') || has('dentist_group') || !!group
  return has(k)
}
function allows(m:Match,s:Settings) {
  return s.flags.every(f=>m.flags[f]) && isPractice(m.fit,s.practice,m.ad.employerGroup) &&
    (!s.radius || (m.miles!=null && m.miles<=s.radius)) && (!s.minimum || (m.pay!=null && m.pay>=s.minimum))
}
function unknownOffices(search:Search,prefs:Preferences,s:Settings,book:Personal,zip:string,scoped:Match[]) {
  const ids=new Set<string>()
  if(!s.context) return ids
  const known=new Set(scoped.filter(m=>m.fresh).map(m=>m.ad.office))
  const origin=center(s.centerZip||prefs.home)
  for(const fit of search.byId.values()) {
    const {row}=fit
    if(!fit.eligible || known.has(row.id) || (zip && row.zip!==zip)) continue
    if(!isPractice(fit,s.practice)) continue
    if(s.radius && (!origin || !row.point || distanceMiles(origin,row.point)>s.radius)) continue
    if(s.flags.includes('saved') && !book.ids.has(row.id)) continue
    if(s.flags.includes('uncontacted') && book.stages[row.id] && book.stages[row.id]!=='interested') continue
    ids.add(row.id)
  }
  return ids
}
function compare(a:Match,b:Match,sort:Settings['sort']) {
  const posted=(b.ad.posted??'').localeCompare(a.ad.posted??'')
  const changed=Date.parse(b.listing.lastMaterialAt||'1970')-Date.parse(a.listing.lastMaterialAt||'1970')
  let difference=0
  switch(sort) {
    case 'posted': difference=posted;break
    case 'updated': difference=changed;break
    case 'mentor': difference=Number(b.flags.mentorship)-Number(a.flags.mentorship) || Number(b.flags.site)-Number(a.flags.site);break
    case 'class2027': difference=Number(b.flags.class2027)-Number(a.flags.class2027);break
    case 'commute': difference=(a.seconds??Infinity)-(b.seconds??Infinity);break
    case 'distance': difference=(a.miles??Infinity)-(b.miles??Infinity);break
    case 'pay': difference=(b.pay??-1)-(a.pay??-1);break
  }
  return difference || b.score-a.score || changed || posted || a.fit.row.name.localeCompare(b.fit.row.name) || a.ad.id.localeCompare(b.ad.id)
}
export function jobResults(pairs:Pair[],events:Activity[],search:Search,prefs:Preferences,s:Settings,
  book:Personal,now:number,stale=false,zip='') {
  const scoped=pairs.flatMap(pair=>{
    const fit=search.byId.get(pair.listing.ad.office)
    if(!fit?.eligible || (zip && fit.row.zip!==zip)) return []
    return [match(pair,fit,prefs,s,book,now,stale)]
  })
  const fits=scoped.filter(m=>allows(m,s))
  const byId=new Map(fits.map(m=>[m.ad.id,m]))
  const ranked=fits.filter(m=>liveStatus(m.ad.status)).sort((a,b)=>Number(b.fresh)-Number(a.fresh)||compare(a,b,s.sort))
  const fresh=ranked.filter(m=>m.fresh)
  const offices=new Map<string,Match[]>()
  for(const m of fresh) {
    const matches=offices.get(m.ad.office)??[]
    matches.push(m)
    offices.set(m.ad.office,matches)
  }
  const updates=events.flatMap(event=>{
    const match=byId.get(event.job)
    return match && event.kind!=='baseline' && within(event.at,s.period,now)?[{event,match}]:[]
  }).sort((a,b)=>Date.parse(b.event.at)-Date.parse(a.event.at) ||
    Number(newlyListed(b.event))-Number(newlyListed(a.event)) || b.match.score-a.match.score)
  const active=scoped.filter(m=>liveStatus(m.ad.status))
  const unknown=unknownOffices(search,prefs,s,book,zip,scoped)
  return {ranked,fresh,offices,updates,active,unknown,all:fits,needs:fits.filter(m=>!liveStatus(m.ad.status)),scoped}
}
export type Results=ReturnType<typeof jobResults>
