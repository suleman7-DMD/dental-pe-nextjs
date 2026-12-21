import {z} from 'zod'
import {differences,facts,statuses,type Facts} from '../jobs/facts'
import {hiring,liveStatus,type Pair} from '../jobs/public'
import {distanceMiles} from '../opportunities/geography'
import type {Prospect} from '../opportunities/evidence'
import type {Index} from '../opportunities/recommend'
import {adDate,atOffice} from './assessment'
import {qty} from './insights'
import type {Watch} from './notebook'
import {polygonIndex} from './footprint'
import type {Point} from './model'
import {siteKey} from './study'

export const BRIEF_KEY='chi-atlas-reviewed-v1'
const date=z.string().regex(/^20\d\d-\d\d-\d\d$/)
const record=z.object({
  zip:z.string(),point:z.tuple([z.number(),z.number()]).optional(),
  contact:z.number(),team:z.number().int().nonnegative(),evidence:z.number(),support:z.boolean(),path:z.boolean(),
})
const snapshotSchema=z.object({
  version:z.literal(1),date,
  directory:z.record(z.string(),record),
  ads:z.object({date,roles:z.record(z.string(),z.object({
    office:z.string(),binding:z.string(),terms:z.record(z.string(),z.string()),
  }))}).optional(),
})
export type Snapshot=z.infer<typeof snapshotSchema>
type RecordState=z.infer<typeof record>
export function readBrief(raw:string|null) {
  try {
    const parsed=snapshotSchema.safeParse(JSON.parse(raw??'null'))
    if(parsed.success)return parsed.data
  } catch {}
}

// Compact local change indicators. Skip routine re-check dates, absolute
// visit times, private notes, personal filters and scanner bookkeeping.
function fingerprint(input:unknown) {
  const text=JSON.stringify(input)
  let h=2166136261
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)
  return h>>>0
}
function observe(r:Prospect):RecordState {
  const o=r.office,p=o.profile
  return {
    zip:r.zip,point:r.point,
    contact:fingerprint([r.name,o.address,o.city,o.phone,o.website]),
    team:r.names,
    evidence:fingerprint([
      p?.notes?.map(n=>JSON.stringify([n.kind,n.scope,[...n.tags].sort(),n.link,n.text])).sort(),
      p?.planStatements?.map(n=>n.product+n.status+n.link).sort(),
      p?.listings?.map(n=>n.ref).sort(),p?.paymentConflict,
      Object.entries(p?.resources?.links||{}).sort(),p?.roster?.link,p?.roster?.scope,o.proof?.grade,
    ]),
    support:atOffice(r,'dso'),path:atOffice(r,'partnership_path'),
  }
}
export function directoryState(index:Index):Snapshot['directory'] {
  return Object.fromEntries(index.rows.map(r=>[r.id,observe(r)]))
}
export function roleState(pairs:Pair[],today:string):Snapshot['ads'] {
  return {date:today,roles:Object.fromEntries(pairs.map(({listing:{ad}})=>[ad.id,{
    office:ad.office,binding:ad.binding,terms:facts(ad) as Record<string,string>,
  }]))}
}
export type Bulletin={kind:'hiring'|'equity'|'saved'|'area'|'market';title:string;detail:string;
  office?:string;job?:string;zip?:string;watch?:string;ids?:string[];newAd?:boolean}

function changes(before:RecordState,after:RecordState) {
  return [
    before.contact!==after.contact?'contact or name':'',
    before.zip!==after.zip||String(before.point)!==String(after.point)?'address pin or ZIP':'',
    before.team!==after.team?'office roster '+(before.team||'unknown')+' → '+(after.team||'unknown'):'',
    before.support!==after.support?'support evidence':'',
    before.path!==after.path?'equity evidence':'',
    before.evidence!==after.evidence?'profile evidence':'',
  ].filter(Boolean)
}
function areaTest(w:Watch) {
  const {range,site}=w
  if(range.unit==='mi')return (p:Point)=>distanceMiles(p,site.point)<=range.value
  if(!w.boundary)return
  const shape=polygonIndex(w.boundary)
  return (p:Point)=>shape.inside(...p)
}
export function digest(before:Snapshot,now:Snapshot,index:Index,pairs:Pair[],saved:Set<string>,areas:string[],watches:Watch[],time:number) {
  const notes:Bulletin[]=[]
  const beforeRows=Object.entries(before.directory),afterRows=Object.entries(now.directory)
  const location=(id:string)=>index.byId.get(id)?.name??'Office record'
  const changed=new Set<string>()
  const paths:string[]=[],support:string[]=[],newIds:string[]=[]
  let missing=0
  for(const [id,r] of afterRows) {
    const prev=before.directory[id]
    if(r.path&&!prev?.path)paths.push(id)
    if(r.support&&!prev?.support)support.push(id)
    if(!prev){newIds.push(id);continue}
    const fields=changes(prev,r)
    if(fields.length) {
      changed.add(id)
      if(saved.has(id))notes.push({kind:'saved',title:location(id),office:id,detail:'Updated '+fields.join(', ')+'. Check the sources.'})
    }
  }
  for(const [id,prev] of beforeRows) {
    if(now.directory[id])continue
    missing++
    if(saved.has(id))notes.push({kind:'saved',title:'Saved office in '+prev.zip,
      detail:'No longer in this edition. The bookmark remains. Confirm its status directly.'})
  }
  const seenJobs=new Set<string>()
  if(before.ads && now.ads) {
    for(const {listing} of pairs) {
      const {ad}=listing,prev=before.ads.roles[ad.id],cur=now.ads.roles[ad.id]
      if(!cur||!now.directory[ad.office])continue
      const same=prev&&prev.office===cur.office&&prev.binding===cur.binding
      const diff=same?differences(prev.terms as Facts,cur.terms as Facts):[]
      if(!same&&!liveStatus(ad.status))continue
      if(same&&!diff.length)continue
      seenJobs.add(ad.office)
      const detail=same?diff.slice(0,3).map(d=>d.field+' · '+(d.before??'unknown')+' → '+(d.after??'unknown')).join('. '):
        (prev?'Office link updated':ad.posted&&ad.posted>before.ads.date&&ad.posted<=now.ads.date?'Newly posted':'Newly observed')+' · '+statuses[ad.status]
      notes.push({kind:'hiring',title:location(ad.office),office:ad.office,job:ad.id,
        newAd:!prev,detail:detail+'. '+adDate(listing)+(liveStatus(ad.status)&&!hiring(listing,time)?' · Recheck overdue':'')})
      if(hiring(listing,time)&&ad.ownership&&ad.ownership!=='none'&&!ad.conflicts?.includes('ownership')&&prev?.terms.ownership!==cur.terms.ownership&&!paths.includes(ad.office))paths.push(ad.office)
    }
    for(const [job,prev] of Object.entries(before.ads.roles)) {
      if(now.ads.roles[job] || !now.directory[prev.office])continue
      seenJobs.add(prev.office)
      notes.push({kind:'hiring',title:location(prev.office),office:prev.office,
        detail:'A previously linked ad is absent from this edition. Check with the office before assuming it closed.'})
    }
  }
  const area=(title:string,match:(r:RecordState)=>boolean,key:{zip:string}|{watch:string})=>{
    const past=new Set(beforeRows.flatMap(([id,r])=>match(r)?[id]:[]))
    const next=new Set(afterRows.flatMap(([id,r])=>match(r)?[id]:[]))
    const added=[...next].filter(id=>!past.has(id))
    const left=[...past].filter(id=>!next.has(id))
    const touched=[...next].filter(id=>past.has(id)&&(changed.has(id)||seenJobs.has(id)))
    if(!added.length && !left.length && !touched.length)return
    notes.push({kind:'area',title,...key,ids:[...added,...touched],detail:past.size+' → '+qty(next.size,'office')+'. '+
      [added.length?added.length+' added':'',left.length?left.length+' no longer listed here':'',
        touched.length?qty(touched.length,'profile or ad change'):''].filter(Boolean).join(' · ')+'.'})
  }
  for(const zip of areas)area((index.byZip.get(zip)?.name||'Saved ZIP')+' · '+zip,r=>r.zip===zip,{zip})
  for(const w of watches) {
    const test=areaTest(w)
    if(test)area(w.title,r=>!!r.point&&test(r.point),{watch:siteKey(w)})
  }
  for(const id of paths)notes.push({kind:'equity',title:location(id),office:id,detail:'Newly documented equity path. Verify branch eligibility and terms.'})
  if(support.length)notes.push({kind:'market',title:qty(support.length,'new DSO support record'),ids:support,
    detail:'New evidence may reflect better coverage or an existing affiliation. Verify the start date.'})
  if(newIds.length||missing)notes.push({kind:'market',title:'Directory movement',ids:newIds,
    detail:qty(newIds.length,'added listing')+' · '+missing+' no longer listed. Edits do not establish openings or closures.'})
  const priority=(n:Bulletin)=>n.kind==='saved'||n.office&&saved.has(n.office)?3:n.kind==='area'?2:n.kind==='equity'?1:0
  return notes.sort((a,b)=>priority(b)-priority(a))
}
