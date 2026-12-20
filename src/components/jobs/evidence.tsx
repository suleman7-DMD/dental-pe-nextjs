'use client'

import {ArrowUpRight,Check,ChevronDown,Clock3,History,RefreshCw} from 'lucide-react'
import type {LiveOffice} from '@/lib/directory/live-directory'
import type {Shortlist} from '@/lib/directory/shortlist'
import {BookmarkButton} from '../directory/office-list'
import {activities,facts,readable,schedules,statuses,terms,titles,type Field} from '@/lib/jobs/facts'
import {elapsed} from '@/lib/jobs/board'
import {support} from '@/lib/jobs/corroboration'
import {hiring,liveStatus,sourceLink,type Activity,type Ad,type Citation,type Pair} from '@/lib/jobs/public'
import {useJobs,useOfficeJobs} from './feed'

const checkTime=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago',timeZoneName:'short'})
const eventTime=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Chicago'})
export const stamp=(ts:string)=>checkTime.format(new Date(ts))
export const shortDay=(s:string)=>eventTime.format(new Date(s.length===10?s+'T12:00:00Z':s))
export function ReceiptNote() {
  const {receipt:r,stale,error,loading,retry,busy,mismatches}=useJobs()
  if(loading) return <p role="status" className="jc-busy"><RefreshCw size={15}/> Checking the daily feed…</p>
  if(!r) return <div className="jc-warning" role="status">Daily job checks unavailable. Your saved work is safe. <button onClick={retry}>Retry</button></div>
  const fault=r.health.problem
  const summary=error?'Refresh unavailable. Showing the last successful check.':
    fault==='partial'?'Partial run. Unchecked offices keep their earlier dates.':
    fault==='rollback'?'An earlier check was restored.':
    fault==='catching_up'?'Catching up on intervening checks.':
    fault?'The newest check could not be accepted. Showing the last successful run.':
    mismatches?'Some ads are hidden because the office details have changed.':
    stale?'Refresh overdue. Verify these older ads before relying on them.':''
  return <>
    <details className="jc-receipt" data-warning={!!summary}>
      <summary><i/>Checked {stamp(r.run.researchAt)}<ChevronDown size={14}/></summary>
      <div>
        <b>All coverage · {r.matched} of {r.submitted} records matched</b>
        <span>{r.current.core} ads in the core area · {r.current.nearby} nearby</span>
        <span>Research {stamp(r.run.researchAt)} · {r.run.completeness} {r.run.mode}</span>
        <span>Published {stamp(r.committedAt)} · Accepted {stamp(r.acceptedAt)}</span>
        <span>Revision {r.run.revision} · {r.run.id}</span>
        {r.lastComplete && r.lastComplete.id!==r.run.id && <span>Last complete check {stamp(r.lastComplete.researchAt)}</span>}
        {!!(r.hidden || r.withheld) && <span>{r.withheld} withheld at import · {r.hidden} hidden after contact checks</span>}
        <span>Last poll {stamp(r.health.attemptedAt)}{fault?' · '+readable(fault):''}</span>
        <p>Checks run in the morning. The app looks for an export while in use. A job ad alone cannot confirm a vacancy or a start date.</p>
        <a href="/api/daily-roles/receipt" rel="noreferrer" target="_blank">View receipt <ArrowUpRight size={13}/></a>
      </div>
    </details>
    {summary && <div role="status" className="jc-warning">{summary} {stale && !summary.includes('overdue') && 'Refresh overdue. '}
      <button onClick={retry} disabled={busy}>{busy?'Checking…':'Retry'}</button></div>}
  </>
}

export function EvidenceLink({source,office,full=false}:{source:Citation;office:LiveOffice;full?:boolean}) {
  const {name,href,label}=sourceLink(source,office)
  const short=name.split(' · ')[0]
  return <span className="jc-source">
    {href?<a href={href} target="_blank" rel="noreferrer">{label==='View source'?short:label}<ArrowUpRight size={14}/></a>:<span>{name}</span>}
    {full && <small>{(label!=='View source'||short!==name) && name!==readable(source.type)?name+' · ':''}{readable(source.type)}
      {source.reliability && ' · '+readable(source.reliability)} · {shortDay(source.checked)}{!source.current?' · Earlier evidence':''}</small>}
  </span>
}
export function ChangeLines({event,compact=false}:{event:Activity;compact?:boolean}) {
  const changes=event.changes.filter(c=>c.field!==terms.status)
  const onlyInitial=changes.length>0 && changes.every(c=>c.before===null) && changes.some(c=>c.field==='Role')
  if(event.kind==='reported' && (!changes.length || onlyInitial)) return <small>The scan flagged an update. Earlier terms are unavailable.</small>
  if(onlyInitial && compact) return null
  if(['missing','inaccessible','expired'].includes(event.kind)) return <small>The employer hasn’t confirmed a closure.</small>
  if(!changes.length) return null
  const rows=changes.map(c=><div className="jc-difference" key={c.field}>
    <span>{c.field}</span>
    <div>{!onlyInitial && <><span>{c.before ?? 'Unknown'}</span> <span aria-label="changed to">→</span> </>}
      <b>{c.after ?? 'No longer stated'}</b></div>
  </div>)
  if(onlyInitial) return <details className="jc-original"><summary>Terms at first check</summary>{rows}</details>
  return compact?<>{rows.slice(0,2)}{rows.length>2 && <small>+ {rows.length-2} more in history</small>}</>:<>{rows}</>
}

export function JobSignals({ad,office}:{ad:Ad;office:LiveOffice}) {
  const info=support(ad,office)
  const explicit=ad.clinical?.mentorship && ad.clinical.mentorship!=='none'
  return <div className="jc-signals">
    {ad.status==='confirmed_open' && <span data-tone="class"><Check size={12}/>Employer confirmed</span>}
    {ad.timing==='class2027' && <span data-tone="class">Class of 2027</span>}
    {ad.timing==='discussion' && <span>2027 discussion</span>}
    {ad.newGrads==='yes' && <span data-tone="grads">New grads welcome</span>}
    {ad.newGrads==='no' && <span>New grads not accepted</span>}
    {(explicit || info.mentoring) && <span>{ad.clinical?.mentorship==='on_site'?'On-site mentor':'Mentorship'}</span>}
    {ad.ownership==='paid_associate_to_owner'?<span data-tone="path">Paid path to ownership</span>:
      ((ad.ownership && ad.ownership!=='none') || info.growth) && <span data-tone="path">Ownership path mentioned</span>}
    {(ad.clinical?.patients || ad.clinical?.newPatientsPerMonth || info.volume) && <span>Patient flow reported</span>}
  </div>
}
export function PayLines({ad}:{ad:Ad}) {
  const f=facts(ad)
  return <>
    {f.advertised && <p className="jc-pay">{f.advertised} <span>advertised</span></p>}
    {f.guarantee && <p className="jc-pay">{f.guarantee}{f.duration && ' · '+f.duration}</p>}
    {!!ad.conflicts?.length && <small className="jc-alert-text">Sources differ on {ad.conflicts.map(k=>k==='posted'?'posting date':k).join(', ')}. Verify with the office.</small>}
  </>
}
function JobDetail({pair,book,showSave}:{pair:Pair;book:Shortlist;showSave:boolean}) {
  const {listing:l,office}=pair,a=l.ad
  const {now,stale}=useJobs()
  const f=facts(a), info=support(a,office)
  const omit:Field[]=['title','status','posted','lastListed','requisition','schedule','advertised','guarantee','duration','conflicts']
  const remaining=(Object.keys(terms) as Field[]).filter(k=>!omit.includes(k) && f[k])
  const current=!stale && hiring(l,now)
  const age=a.posted && a.lastVerified?elapsed(a.posted,a.lastVerified):undefined
  return <article className="jc-job" data-key={a.id}>
    <div className="jc-job-title"><h4>{titles[a.title]}{schedules[a.schedule] && ' · '+schedules[a.schedule]}</h4>
      <span data-past={!current}>{current?statuses[a.status]:liveStatus(a.status)?'Last known ad':statuses[a.status]}</span></div>
    {a.requisition && <p className="jc-sub">Requisition {a.requisition}</p>}
    <p className="jc-sub">{a.posted?'Posted '+shortDay(a.posted):'Posting date unknown'}{a.lastListed && ' · Listed '+shortDay(a.lastListed)} · {a.status==='missing'?'Missing since '+shortDay(l.statusAt):'Checked '+shortDay(l.observedAt)}</p>
    {!current && l.lastActiveAt && <p className="jc-sub">Last active check {shortDay(l.lastActiveAt)}</p>}
    {!current && <p className="jc-warning">{a.status==='confirmed_closed'?'The employer confirmed closure.':'Current availability is unknown.'} Any terms shown are historical.</p>}
    <JobSignals ad={a} office={office}/>
    <PayLines ad={a}/>
    {info.guarantee && <p>Daily guarantee mentioned. Amount unknown.</p>}
    {a.compensation?.advertised && !a.compensation.guarantee && !info.guarantee && <small>Guaranteed amount unknown.</small>}
    <p className="jc-sub">{!a.newGrads && 'New-grad eligibility unknown. '}{a.timing==='unspecified'?'2027 timing unconfirmed.':'Confirm a specific start date directly.'}</p>
    <div className="jc-sources">{a.sources.map(s=><EvidenceLink key={s.key} office={office} source={s} full/>)}
      {showSave && <BookmarkButton book={book} id={a.office} job={a.id} name={a.requisition || titles[a.title]} label/>}
    </div>
    <details className="jc-terms">
      <summary>Terms &amp; evidence <ChevronDown size={15}/></summary>
      <dl>{remaining.map(k=><div key={k}><dt>{terms[k]}</dt><dd>{f[k]}</dd></div>)}
        <div><dt>First seen</dt><dd>{shortDay(a.firstSeen || l.firstObserved)}{!a.firstSeen?' in this app':''}</dd></div>
        <div><dt>Verified</dt><dd>{a.lastVerified?shortDay(a.lastVerified):'Unknown'}</dd></div>
        {(a.lastChanged || l.lastMaterialAt) && <div><dt>Last change</dt><dd>{shortDay(a.lastChanged || l.lastMaterialAt!)}</dd></div>}
        {age!=null && age>=0 && <div><dt>Posting age</dt><dd>{age} days at last verification</dd></div>}
        {l.reposts>0 && <div><dt>Reposts</dt><dd>{l.reposts} recorded</dd></div>}
        {l.campaigns>1 && <div><dt>Hiring cycles</dt><dd>{l.campaigns} including confirmed reopenings</dd></div>}
      </dl>
      <p>Posting age doesn’t establish continuous advertising. Confirm exact terms before applying.</p>
      {info.note && <p className="jc-added"><strong>Same ad · Directory review {shortDay(info.note.date)}</strong>{info.note.text}</p>}
    </details>
  </article>
}
export function OfficeHiring({office,book,selected}:{office:LiveOffice;book:Shortlist;selected?:string}) {
  const {pairs,history,ready,error}=useOfficeJobs(office.location_id||undefined)
  const {receipt}=useJobs()
  if(!pairs.length) {
    if(error) return <p className="dir-section jc-sub">Daily job checks unavailable. Check with the office.</p>
    if(ready && office.profile?.notes?.some(n=>n.kind==='work')) return <p className="dir-section jc-sub">No matched ad in the daily checks. A careers page or older mention alone doesn’t establish hiring.</p>
    return null
  }
  const saved=book.jobs[office.location_id!]?.ids
  const priority=({listing:{ad}}:Pair)=>Number(ad.id===selected)*4+Number(saved?.includes(ad.id)??false)*2+Number(liveStatus(ad.status))
  const ordered=[...pairs].sort((a,b)=>priority(b)-priority(a))
  return <section className="dir-section jc-profile">
    <div className="jc-header"><h3><Clock3 size={16}/> Daily Job Checks</h3><small>{pairs.length} {pairs.length===1?'record':'records'}</small></div>
    {(error || receipt?.health.problem) && <p className="jc-warning">Updates limited. Check the dates on each record.</p>}
    {ordered.map(p=><JobDetail pair={p} book={book} showSave={pairs.length>1 && selected!==p.listing.ad.id} key={p.listing.ad.id}/>)}
    {!!history.length && <details className="jc-timeline">
      <summary><History size={16}/> Hiring history · {history.length} <ChevronDown size={16}/></summary>
      {history.map(e=>{
        const ad=pairs.find(p=>p.listing.ad.id===e.job)?.listing.ad
        return <article key={e.run+e.job}>
          <time dateTime={e.at}>{shortDay(e.at)}{ad && pairs.length>1?' · '+(ad.requisition || titles[ad.title]):''}</time>
          <b>{activities[e.kind]}</b>
          <ChangeLines event={e}/>
          {e.sources.map(s=><EvidenceLink key={s.key} office={office} source={s}/>)}
        </article>
      })}
      <small>Repeat ads can have many causes. Staff turnover is unknown.</small>
    </details>}
  </section>
}
