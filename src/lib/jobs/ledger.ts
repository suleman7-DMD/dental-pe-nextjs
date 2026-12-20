import {createHash} from 'node:crypto'
import type {DailyAd, DailyFeed} from '../directory/daily-jobs'
import {adSource} from '../directory/daily-jobs'
import type {DirectorySnapshot} from '../directory/live-directory'
import {active, decode, demand, packet, timestamp, type Packet, type Run} from './contract'
import {differences, facts, positiveChange} from './facts'
import {reconcile,safeEvent} from './corroboration'
import {directoryIndex, linkedListings, overdue, sloop, totals, type Acceptance, type Activity,
  type Ad, type Citation, type Health, type JobsData, type Kind, type Listing, type Pair} from './public'

export type Directory=Pick<DirectorySnapshot,'visible'|'zips'>
export type Publication={commit:string; committedAt:string; body:string}
type Entry=Listing & {keys:string[]; requisitions:string[]; prior?:Ad}
export type Book={
  format:1; sequence:number; latest:Acceptance; highWater:number; newestResearch:string
  lastComplete:Run|null; entries:Entry[]; events:Activity[]; restoredFrom:number|null; cursor:string
}
export const digest=(text:string|Uint8Array)=>createHash('sha256').update(text).digest('hex')
export const publicId=(key:string)=>'job-'+digest(key).slice(0,24)
export const nearbyZips=(d:Directory)=>new Set(d.zips.filter(z=>z.nearby).map(z=>z.zip))

function legacySource(key:string,checked:string):Citation {
  const type=key.startsWith('cds-')?'society':/^(?:indeed-|djc-)/.test(key)?'board':'employer_ad'
  return {key,type,checked,current:true}
}
export function fromLegacy(a:DailyAd,date:string):Ad {
  return {
    id:publicId(a.source),office:a.office,binding:a.binding,identity:'verified_single_office',title:'dentist',
    schedule:a.schedule,timing:a.timing,...(a.newGrads?{newGrads:'yes'}:{}),
    posted:a.posted,firstSeen:null,lastVerified:date,lastChanged:null,status:'ad_visible',change:a.change,
    sources:[legacySource(a.source,date)],
    ...(a.advertised?{compensation:{advertised:{min:a.advertised[0],max:a.advertised[1],unit:a.advertised[2]}}}:{}),
  }
}
function runFor(input:Packet,pub:Publication,prior:Book|null):Run {
  if(input.version===2) return input.run
  const researchAt=input.checkedAt
  return {
    id:'legacy-'+timestamp(Date.parse(researchAt)),researchAt,publishedAt:pub.committedAt,
    revision:(prior?.highWater || 0)+1,previous:prior?.latest.run.id ?? null,
    previousComparable:prior?.lastComplete?.id ?? null,mode:'snapshot',completeness:'complete',
  }
}
const union=(a:string[],b:string[])=>[...new Set([...a,...b])]
const reqs=(a:Ad)=>a.requisition?[a.office+'|'+a.requisition,...(a.employerGroup && a.employerGroup!=='other_verified_group'?[a.employerGroup+'|'+a.requisition]:[])]:[]
function identify(ad:Ad,old:Entry|undefined,used:Map<string,string>) {
  demand(!old || old.ad.office===ad.office,'identity')
  if(old?.ad.requisition && ad.requisition) demand(old.ad.requisition===ad.requisition,'duplicate')
  if(old?.ad.status==='confirmed_closed') {
    // A job board becoming inaccessible after a closure cannot erase that
    // confirmation. An unchanged closed record can simply be omitted.
    demand(ad.status==='confirmed_closed' || ad.status==='confirmed_open','source')
  }
  if(old?.ad.lastListed && ad.lastListed) demand(ad.lastListed>=old.ad.lastListed,'order')
  if(old?.ad.posted && ad.change==='reposted') demand(!ad.posted || ad.posted===old.ad.posted,'conflict')
  if(old && old.ad.binding!==ad.binding) {
    // Only an explicitly reverified office can start a new, separate timeline.
    demand(ad.sources.some(s=>s.current && s.reliability==='primary' && s.type.startsWith('employer_')),'identity')
  }
  const keys=union(old?.keys ?? [],ad.sources.map(s=>s.key))
  const requisitions=union(old?.requisitions ?? [],reqs(ad))
  for(const key of [...keys,...requisitions]) {
    demand(!used.has(key) || used.get(key)===ad.id,'duplicate')
    used.set(key,ad.id)
  }
  return {keys,requisitions}
}

function eventFor(ad:Ad,old:Entry|undefined,run:Run,baseline:boolean,legacy:boolean):Activity|null {
  const prev=old?.ad
  const prior=old?.prior ?? prev
  const seen=active(ad.status)
  const before=prior && seen?{...facts(prior),status:prev && facts(prev).status}:prev?{status:facts(prev).status}:{}
  const after=seen?facts(ad):{status:facts(ad).status}
  const changes=differences(before,after)
  const switched=prev && prev.status!==ad.status
  const freshFlag=!prev || ad.change!==prev.change || prev.posted!==ad.posted ||
    (!legacy && (prev.lastListed!==ad.lastListed || prev.lastChanged!==ad.lastChanged))
  const recent=ad.posted && Date.parse(run.researchAt.slice(0,10))-Date.parse(ad.posted)<7*86_400_000
  let kind:Kind
  if (ad.status!=='ad_visible' && ad.status!=='confirmed_open') {
    if (prev && !switched) return null
    kind=ad.status
  } else if ((prev?.status==='confirmed_closed' || (ad.change==='reopened' && (!prev || !active(prev.status)))) && ad.status==='confirmed_open') kind='reopened'
  else if (ad.change==='reposted' && (!prev || ad.lastListed!==prev.lastListed)) kind='reposted'
  else if (prev && !active(prev.status)) kind='restored'
  else if (ad.status==='confirmed_open' && switched) kind='confirmed_open'
  else if (ad.change==='posted' && !prev) kind=recent?'posted':'found'
  else if (prev && changes.length) kind='updated'
  else if (ad.change==='refreshed' && freshFlag) kind='refreshed'
  else if ((ad.change==='changed' || (legacy && ad.change==='reopened')) && freshFlag) kind='reported'
  else if (!prev) kind=baseline && ad.change!=='found'?'baseline':'found'
  else return null
  return {kind,job:ad.id,office:ad.office,binding:ad.binding,at:run.researchAt,run:run.id,
    changes,sources:ad.sources.filter(s=>s.current),improved:!!(seen && prior && positiveChange(prior,ad))}
}
function nextEntry(ad:Ad,previous:Entry|undefined,run:Run,used:Map<string,string>,baseline:boolean,legacy:boolean,events:Activity[]):Entry {
  const ids=identify(ad,previous,used)
  const old=previous?.ad.binding===ad.binding?previous:undefined
  const activity=eventFor(ad,old,run,baseline,legacy)
  const at=run.researchAt
  if(activity) events.push(activity)
  const prior=old?.prior ?? old?.ad
  return {
    ad,...ids,observedAt:at,statusAt:old?.ad.status===ad.status?old.statusAt:at,
    firstObserved:old?.firstObserved ?? at,lastActiveAt:active(ad.status)?at:old?.lastActiveAt ?? null,
    lastMaterialAt:activity && activity.kind!=='baseline'?at:old?.lastMaterialAt ?? null,
    campaigns:old?.campaigns ? old.campaigns+Number(activity?.kind==='reopened') : Number(active(ad.status)),
    reposts:(old?.reposts ?? 0)+Number(activity?.kind==='reposted'),
    ...(!active(ad.status) && prior && active(prior.status)?{prior}:{}),
  }
}
function omitted(old:Entry,run:Run,events:Activity[]):Entry {
  if(!active(old.ad.status)) return old
  const ad:Ad={...old.ad,status:'missing',change:'unknown',sources:old.ad.sources.map(s=>({...s,current:false}))}
  const event=eventFor(ad,old,run,false,false)
  if(event) events.push(event)
  return {...old,ad,prior:old.ad,lastMaterialAt:run.researchAt,statusAt:run.researchAt}
}

export async function apply(prior:Book|null,pub:Publication,directory:Directory,now=Date.now()):Promise<Book> {
  demand(/^[0-9a-f]{40}$/.test(pub.commit) && Number.isFinite(Date.parse(pub.committedAt)),'upstream')
  const input=packet(decode(pub.body),now), legacy=input.version===1
  const sha256=digest(pub.body),run=runFor(input,pub,prior)
  if (prior && prior.latest.sha256===sha256) return prior
  demand(run.completeness!=='failed','failed')
  if(!prior) demand(run.mode==='snapshot' && run.completeness==='complete','gap')
  demand(!prior || !legacy || prior.latest.version===1,'order')
  demand(run.previous===(prior?.latest.run.id??null) && run.previousComparable===(prior?.lastComplete?.id??null),'gap')
  demand(!prior || Date.parse(run.researchAt)>Date.parse(prior.newestResearch),'order')
  demand(run.revision===(prior?.highWater ?? 0)+1,'order')
  demand(Date.parse(run.researchAt)<=Date.parse(pub.committedAt)+300_000 && Date.parse(run.publishedAt)<=Date.parse(pub.committedAt)+300_000,'future')
  const rows:Ad[]=input.version===1 ? input.jobs.map(j=>fromLegacy(j,input.checkedAt.slice(0,10))) : input.jobs
  const lookup=directoryIndex(directory.visible)
  const offices=await Promise.all(rows.map(lookup))
  const entries=new Map(prior?.entries.map(e=>[e.ad.id,e]))
  const used=new Map<string,string>()
  for(const e of entries.values()) for(const key of [...e.keys,...e.requisitions]) used.set(key,e.ad.id)
  const events:Activity[]=[],touched=new Set<string>()
  let withheld=0
  for(const [i,ad] of rows.entries()) {
    const p=offices[i],old=entries.get(ad.id)
    if(!p || (legacy && old && (old.ad.binding!==ad.binding || old.ad.office!==ad.office))) {
      // v1 is a read-only snapshot. A directory correction can invalidate one
      // row independently. Omit its data, retaining its last valid observation.
      demand(legacy,'identity')
      withheld++
      continue
    }
    if(legacy && old?.ad.posted && ad.posted && old.ad.posted!==ad.posted) {
      // A v1 source can replace the date when an ad is refreshed. Retain
      // the original separately and never promote this as a new position.
      if(ad.posted>old.ad.posted) {
        ad.lastListed=ad.posted
        ad.posted=old.ad.posted
      } else {
        ad.posted=null
        ad.conflicts=['posted']
      }
    }
    if((sloop(p) || (legacy && ad.sources.some(s=>s.key==='cds-flex'))) && ad.compensation) {
      demand(legacy,'conflict')
      delete ad.compensation
      ad.conflicts=[...(ad.conflicts??[]),'pay']
    }
    if(legacy && ad.sources.some(s=>s.key==='cds-sloop') && ad.schedule!=='unspecified') {
      ad.schedule='unspecified'
      ad.conflicts=[...(ad.conflicts??[]),'schedule']
    }
    touched.add(ad.id)
    entries.set(ad.id,nextEntry(ad,old,run,used,!prior,legacy,events))
  }
  demand(!withheld || touched.size>0,'identity')
  if(run.mode==='snapshot' && run.completeness==='complete' && !withheld) {
    const previous=(prior?.entries ?? []).filter(e=>active(e.ad.status))
    const unseen=previous.filter(e=>!touched.has(e.ad.id))
    // A truncated file must not take most of the map offline. A large real
    // departure can be described by explicit statuses or a verified delta.
    demand(unseen.length<=Math.max(2,Math.floor(previous.length/4)),'partial')
    for(const old of unseen) entries.set(old.ad.id,omitted(old,run,events))
  }
  const all=[...entries.values()]
  const pairs=await linkedListings(all,directory.visible)
  const latest:Acceptance={
    version:input.version,run,commit:pub.commit,committedAt:pub.committedAt,sha256,acceptedAt:new Date(now).toISOString(),
    submitted:rows.length,matched:touched.size,withheld,events:events.filter(e=>e.kind!=='baseline').length,
    counts:totals(pairs,nearbyZips(directory)),
  }
  return {
    format:1,latest,sequence:(prior?.sequence ?? 0)+1,highWater:run.revision,newestResearch:run.researchAt,
    lastComplete:run.completeness==='complete' && !withheld?run:prior?.lastComplete ?? null,
    entries:all,events:events.concat(prior?.events ?? []),restoredFrom:null,cursor:pub.commit,
  }
}

// Never serialize the storage envelope or internal alias map into a response.
function publicListing(e:Entry):Listing {
  const {ad,observedAt,statusAt,firstObserved,lastMaterialAt,lastActiveAt,campaigns,reposts}=e
  return {ad,observedAt,statusAt,firstObserved,lastMaterialAt,lastActiveAt,campaigns,reposts}
}
export async function projection(book:Book,directory:Directory,health:Health,now=Date.now()):Promise<JobsData> {
  const pairs:Pair[]=(await linkedListings(book.entries.map(publicListing),directory.visible))
    .map(p=>({...p,listing:reconcile(p.listing,p.office)}))
  const allowed=new Map(pairs.map(p=>[p.listing.ad.id,p.listing.ad]))
  const events=book.events.flatMap(e=>{
    const ad=allowed.get(e.job)
    return ad && ad.binding===e.binding?[safeEvent(e,ad)]:[]
  })
  const receipt={...book.latest,sequence:book.sequence,highWater:book.highWater,newestResearch:book.newestResearch,
    lastComplete:book.lastComplete,health,stale:overdue(book.latest.run.researchAt,now),
    current:totals(pairs,nearbyZips(directory)),hidden:book.entries.length-pairs.length,restoredFrom:book.restoredFrom}
  return {format:1,receipt,listings:pairs.map(p=>p.listing),events}
}

// Existing v1 clients can still consume representable, observed ads only.
// Never republish a prior observation under a later check timestamp.
export function compatibility(data:JobsData):DailyFeed {
  const checkedAt=data.receipt.run.researchAt
  const jobs:DailyAd[]=[]
  for(const {ad,observedAt} of data.listings) {
    if(observedAt!==checkedAt || !active(ad.status)) continue
    const key=ad.sources.find(s=>s.current && adSource(s.key))?.key
    if(!key) continue
    const p=ad.compensation?.advertised
    const advertised:DailyAd['advertised']=p && Number.isInteger(p.min) && Number.isInteger(p.max) &&
      (p.unit==='day' && p.min>=100 && p.max<=5000 || p.unit==='year' && p.min>=30000 && p.max<=1000000)?[p.min,p.max,p.unit]:null
    jobs.push({office:ad.office,binding:ad.binding,source:key,timing:ad.timing,schedule:ad.schedule,
      newGrads:ad.newGrads==='yes',posted:ad.posted,advertised,change:ad.change==='reposted'?'refreshed':ad.change})
  }
  return {version:1,checkedAt,jobs:jobs.slice(0,1000)}
}
