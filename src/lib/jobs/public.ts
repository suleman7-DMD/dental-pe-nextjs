import {adSource, directOffice, officeBinding} from '../directory/daily-jobs'
import {safeWebsite} from '../directory/contact'
import type {ProfileNote} from '../directory/profiles'
import type {LiveOffice} from '../directory/live-directory'
import type {Fault, Job, Run, Source, Status} from './contract'

// The original feed does not make a reliability claim, report a discovery date,
// or distinguish "not mentioned" from "not accepted". Preserve those unknowns.
export type Citation=Omit<Source,'reliability'> & {reliability?:Source['reliability']}
export type Ad=Omit<Job,'firstSeen'|'sources'> & {firstSeen:string|null; sources:Citation[]}
export type Listing={
  ad:Ad
  observedAt:string
  statusAt:string
  firstObserved:string
  lastMaterialAt:string|null
  lastActiveAt:string|null
  campaigns:number
  reposts:number
}
export type Kind='baseline'|'posted'|'found'|'reposted'|'refreshed'|'reopened'|'restored'|'updated'|'reported'|Exclude<Status,'ad_visible'>
export type Difference={field:string; before:string|null; after:string|null}
export type Activity={
  job:string; office:string; binding:string; at:string; run:string; kind:Kind
  changes:Difference[]; sources:Citation[]; improved:boolean
}
export type Totals={
  listed:number; core:number; nearby:number; offices:number; class2027:number; newGrads:number
  confirmed:number; missing:number; expired:number; inaccessible:number; closed:number
}
export type Acceptance={
  run:Run; version:1|2; commit:string; committedAt:string; sha256:string; acceptedAt:string
  submitted:number; matched:number; withheld:number; events:number; counts:Totals
}
export type Health={
  attemptedAt:string; head:string|null; problem:Fault|null; failures:number
}
export type Receipt=Acceptance & {
  sequence:number; highWater:number; newestResearch:string; lastComplete:Run|null
  health:Health; stale:boolean; current:Totals; hidden:number; restoredFrom:number|null
}
export type JobsData={format:1; receipt:Receipt; listings:Listing[]; events:Activity[]}
export type Pair={listing:Listing; office:LiveOffice}
export const liveStatus=(status:Status)=>status==='confirmed_open'||status==='ad_visible'
export const dayMs=86_400_000
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'2-digit',year:'numeric',month:'2-digit',day:'2-digit'})
function easternDay(ts:number) {
  const pieces=Object.fromEntries(eastern.formatToParts(ts).map(p=>[p.type,p.value]))
  return {date:pieces.year+'-'+pieces.month+'-'+pieces.day,hour:Number(pieces.hour)}
}
// Give the 08:00 Eastern run two hours. Handle both clock changes.
export function overdue(checked:string,now=Date.now()) {
  const then=Date.parse(checked)
  if (!Number.isFinite(then) || then>now+300_000 || now-then>36*3600_000) return true
  const today=easternDay(now)
  return today.hour>=10 && easternDay(then).date<today.date
}
export const hiring=(l:Listing,now=Date.now())=>liveStatus(l.ad.status) && !overdue(l.observedAt,now)
export const sloop=(p:LiveOffice)=>/\bsloop dental\b/i.test(p.practice_name || '')
// A work note may describe another role at the same street or a standing
// invitation. Require a single office-scoped ad and the same public source.
export function sourceNote(n:ProfileNote,s:Citation) {
  if(n.scope!=='office' || n.kind!=='work' || !n.tags.includes('dentist_role')) return false
  const direct=adSource(s.key)?.[1]
  if(direct && direct.replace(/\/$/,'')===n.link.replace(/\/$/,'')) return true
  try {
    const u=new URL(n.link)
    if(u.protocol!=='https:') return false
    if(s.key.startsWith('aspen-')) return u.hostname==='careers.aspendental.com' && u.pathname.split('/').includes(s.key.slice(6))
    if(s.key.startsWith('hireology-')) return u.hostname==='careers.hireology.com' && u.pathname.split('/').includes(s.key.slice(10))
    if(s.key.startsWith('indeed-')) return /^(www\.)?indeed\.com$/.test(u.hostname) && u.searchParams.get('jk')===s.key.slice(7)
    if(s.key.startsWith('djc-')) return u.hostname==='www.dentistjobconnect.com' && u.pathname.startsWith('/job/'+s.key.slice(4)+'/')
  } catch { return false }
  return false
}
export function officeUrl(p:LiveOffice,kind:Citation['officeLink']) {
  const work=kind==='work'?p.profile?.notes?.filter(n=>n.kind==='work' && n.scope==='office' && n.tags.includes('dentist_role')):null
  const path=kind==='careers'?p.profile?.resources?.links.jobs:
    kind==='work'?(work?.length===1?work[0].link:undefined):p.website
  return safeWebsite(path)
}
export function sourceLink(s:Citation,p:LiveOffice) {
  const [name,url]=adSource(s.key) || [{employer_ad:'Employer ad',employer_notice:'Employer notice',
    society:'Society listing',board:'Job board',agency:'Agency ad'}[s.type]]
  const jobNote=p.profile?.notes?.find(n=>sourceNote(n,s))?.link
  const adUrl=url || (s.key.startsWith('indeed-')?'https://www.indeed.com/viewjob?jk='+s.key.slice(7):safeWebsite(jobNote))
  const careers=officeUrl(p,'careers') || safeWebsite(p.profile?.notes?.find(n=>n.kind==='work' && n.tags.includes('careers') && !n.tags.includes('dentist_role'))?.link)
  return {name,href:adUrl || (s.officeLink && officeUrl(p,s.officeLink)) || careers || officeUrl(p,'website'),
    label:adUrl?'View source':s.officeLink==='work'?'Office source':s.officeLink==='website'?'Office website':careers?'Careers page':'Office website'}
}

// Never match on a nearest address, a group name or a shared practice URL.
export function directoryIndex(offices:LiveOffice[]) {
  const index=new Map<string,LiveOffice|null>()
  const hashes=new Map<string,Promise<string>>()
  for(const p of offices) {
    const id=p.location_id
    if(id) index.set(id,index.has(id)?null:p)
  }
  return async (ad:Pick<Ad,'office'|'binding'|'sources'>) => {
    const p=index.get(ad.office)
    if(!p || !directOffice(p)) return null
    const digest=hashes.get(ad.office) || officeBinding(p)
    hashes.set(ad.office,digest)
    if(await digest!==ad.binding) return null
    for(const source of ad.sources) {
      if (source.current && source.officeLink && !officeUrl(p,source.officeLink)) return null
      if(source.key==='cds-sloop' && !sloop(p)) return null
      if(source.key.startsWith('aspen-') && !/\baspen dental\b/i.test(p.practice_name || '')) return null
    }
    return p
  }
}

export async function linkedListings(list:Listing[],offices:LiveOffice[]) {
  const lookup=directoryIndex(offices)
  const pairs=await Promise.all(list.map(async listing=>{
    const p=await lookup(listing.ad)
    if(!p || (sloop(p) && listing.ad.compensation)) return null
    return {listing,office:p}
  }))
  return pairs.filter((p):p is Pair=>!!p)
}

export function totals(pairs:Pair[],nearby:Set<string>):Totals {
  const ads=pairs.map(p=>p.listing.ad)
  const active=ads.filter(j=>liveStatus(j.status))
  const n=pairs.filter(p=>liveStatus(p.listing.ad.status) && nearby.has(p.office.zip!)).length
  const count=(s:Status)=>ads.filter(j=>j.status===s).length
  return {
    listed:active.length,core:active.length-n,nearby:n,offices:new Set(active.map(j=>j.office)).size,
    class2027:active.filter(j=>j.timing==='class2027').length,newGrads:active.filter(j=>j.newGrads==='yes').length,
    confirmed:count('confirmed_open'),missing:count('missing'),expired:count('expired'),
    inaccessible:count('inaccessible'),closed:count('confirmed_closed'),
  }
}
