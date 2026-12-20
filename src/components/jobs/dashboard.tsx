'use client'

import {useState} from 'react'
import {ArrowLeft,ArrowUpDown,ArrowUpRight,BellRing,CarFront,ChevronDown,ChevronRight,MapPin,Plus,SlidersHorizontal,X} from 'lucide-react'
import {activities,schedules,statuses,titles} from '@/lib/jobs/facts'
import {groupLocations} from '@/lib/jobs/groups'
import {chooseFlag,elapsed,filters,minimumLabel,needsCheck,newlyListed,periods,practices,sorts,within,
  type Match,type Results,type Settings} from '@/lib/jobs/board'
import {liveStatus} from '@/lib/jobs/public'
import {stages} from '@/lib/directory/shortlist'
import {defaults} from '@/lib/opportunities/recommend'
import {BookmarkButton} from '../directory/office-list'
import {useFinder} from '../opportunities/context'
import {driveLabel} from '../opportunities/office'
import {ChangeLines,EvidenceLink,JobSignals,PayLines,ReceiptNote,shortDay} from './evidence'
import {useJobs} from './feed'
import {FlagChoice} from './filters'
import {Lakefront} from './brief'

const ads=(n:number)=>n===1?'1 ad':n+' ads'
const qty=(n:number)=>n===1?'1 change':n+' changes'
export function DailyLink({expanded=false}:{expanded?:boolean}) {
  const {board,jobView,prefs,screens}=useFinder()
  const {receipt,loading,ready,stale,error,now}=useJobs()
  const pending=!!prefs.home&&!screens[prefs.home]?.times
  const {active,ranked,updates}=board.results
  const n=updates.filter(u=>within(u.event.at,1,now)).length
  const summary=loading?'Checking ads…':!receipt?'Check unavailable':pending?screens[prefs.home]?.error?'Drive unavailable':'Checking drives…':stale?'Refresh overdue':
    error || receipt.health.problem?'Check limited':!within(receipt.run.researchAt,1,now)?'Last check '+shortDay(receipt.run.researchAt):
    ads(ranked.length)+(board.count?' in search':'')+' · '+(n?qty(n)+' today':'No changes today')
  return <section className="jc-invite">
    <button className="jc-start" onClick={()=>jobView(true)} aria-label="Daily Job Checks">
      <span className="jc-bell"><BellRing size={18}/></span>
      <span><strong>Daily Job Checks</strong><small>{summary}</small></span>
      <ChevronRight size={18}/>
    </button>
    {expanded && <>
      <ReceiptNote/>
      {ready&&!pending&&!stale&&!error&&<div className="jc-row">
        <button className="jc-chip" onClick={()=>jobView(true,'class2027')}>Class of 2027 · {active.filter(m=>m.flags.class2027).length}</button>
        <button className="jc-chip" onClick={()=>jobView(true,'grads')}>New grads · {active.filter(m=>m.flags.grads).length}</button>
      </div>}
      <p className="jc-sub">Daily ads and directory mentions can overlap. The same office can appear in both.</p>
    </>}
  </section>
}

function Card({match:m}:{match:Match}) {
  const {open,book,prefs,setHover,hover,focus,board}=useFinder()
  const {ad:a,office:o,fit,listing:l,info}=m
  const source=a.sources.find(s=>s.current) || a.sources[0]
  const stage=book.stages[a.office]
  const title=titles[a.title],schedule=schedules[a.schedule]
  const age=a.posted && a.lastVerified?elapsed(a.posted,a.lastVerified):null
  const date=a.posted?'Posted '+shortDay(a.posted):'Undated ad'
  return <article className="jc-card" data-key={a.id} data-office={a.office} data-active={m.fresh} data-hover={hover===a.office}
    onFocus={()=>setHover(a.office)} onBlur={()=>setHover('')} onMouseEnter={()=>setHover(a.office)} onMouseLeave={()=>setHover('')}>
    <header>
      <button className="jc-card-title" onClick={()=>open(a.office,a.id)}><strong>{fit.row.name}</strong>
        <span>{o.address} · {o.city} {fit.row.zip}</span></button>
      <BookmarkButton book={book} id={a.office} job={a.id} name={fit.row.name} label/>
    </header>
    <div className="jc-line"><span>{title}{a.requisition?' · '+a.requisition:''}{schedule?' · '+schedule:''}</span>
      {stage && stage!=='interested' && <span className="jc-stage">{stages[stage]}</span>}</div>
    {!m.fresh && <strong className="jc-alert-text">{liveStatus(a.status)?'Last known ad':statuses[a.status]} · Check directly</strong>}
    <JobSignals ad={a} office={o}/>
    <PayLines ad={a}/>
    {info.guarantee && <p className="jc-sub">Daily guarantee mentioned · Amount unknown</p>}
    <div className="jc-sub">{date} · {a.status==='missing'?'Missing since '+shortDay(l.statusAt):'Checked '+shortDay(l.observedAt)}</div>
    {(prefs.home || m.miles!=null) && <p className="jc-trip">
      {prefs.home && <><CarFront size={15}/>{driveLabel(fit.drive)}</>}
      {m.miles!=null && <><MapPin size={14}/>{m.miles.toFixed(1)} mi</>}</p>}
    <details className="jc-why"><summary>Why this match <ChevronDown size={14}/></summary>
      {m.points.length?<div className="jc-scoring">{m.points.map((p,i)=>
        <span key={p.label+i}>{p.label} <b>+{p.weight}</b></span>)}</div>:<p>There’s an ad at this office. No extra match signals are known for your priorities.</p>}
      <p>{m.score} evidence points · {sorts[board.settings.sort]}. Unknowns carry no deduction. {age!=null && age>=0 && age+' days from posting to last verification.'}</p>
      {(info.growth || info.mentoring || info.volume || info.guarantee) && info.note && <p>Supplemented by a directory review of this ad on {shortDay(info.note.date)}. See terms in the office profile.</p>}
      {prefs.home && <p>Separate estimated drives from {prefs.home}, without traffic. Miles are straight-line distance from {board.settings.centerZip || prefs.home}.</p>}
      {a.timing==='class2027'?<p>The ad names your class. Ask about a summer start.</p>:<p>Summer 2027 start unconfirmed.</p>}
    </details>
    <footer>
      <button className="jc-details" onClick={()=>open(a.office,a.id)}>Details &amp; history <ChevronRight size={15}/></button>
      <EvidenceLink source={source} office={o}/>
      {m.fresh && fit.row.point && <button className="jc-pin" onClick={()=>focus(a.office,a.id)} title="Show on map" aria-label={'Map '+fit.row.name}><MapPin size={16}/></button>}
    </footer>
  </article>
}
type FeedGroup='all'|'new'|'improved'|'check'
function Changes() {
  const {board:{settings,change,results},open,book}=useFinder()
  const {receipt,now}=useJobs()
  const waiting=settings.period===1 && receipt && !within(receipt.run.researchAt,1,now)
  const [group,select]=useState<FeedGroup>('all')
  const [more,reveal]=useState(2)
  const {updates}=results
  const categories:{key:FeedGroup;label:string;items:Results['updates']}[]=[
    {key:'all',label:'All',items:updates},
    {key:'new',label:'New',items:updates.filter(e=>newlyListed(e.event))},
    {key:'improved',label:'Improved',items:updates.filter(e=>e.event.improved)},
    {key:'check',label:updates.some(e=>e.event.kind==='confirmed_closed')?'Off list':'Verify',items:updates.filter(e=>needsCheck(e.event))},
  ]
  const items=categories.find(c=>c.key===group && c.items.length)?.items ?? updates
  return <section className="jc-changes" aria-label="Daily changes">
    <div className="jc-row jc-range" role="group" aria-label="Change period">
      {periods.map(n=><button key={n} onClick={()=>{change({period:n});select('all');reveal(2)}} aria-pressed={settings.period===n}>
        {n===1?'Today':!n?'All':n+' days'}</button>)}
    </div>
    {!updates.length?waiting?<div className="jc-zero">
      Today’s check hasn’t arrived. <button className="jc-inline" onClick={()=>{change({period:7});select('all');reveal(2)}}>See the last 7 days</button>
    </div>:<p className="jc-zero">No recorded changes {settings.period===1?'today':'in this period'} for this search.</p>:<>
      <div className="jc-tallies" aria-label="Change types">
        {categories.map(c=><button key={c.key} onClick={()=>{select(c.key);reveal(4)}} disabled={!c.items.length}
          aria-pressed={c.items===items}><b>{c.items.length}</b> {c.label}</button>)}
      </div>
      {items.slice(0,more).map(({match:m,event:e})=><div className="jc-change-row" key={e.job+e.run}>
        <button className="jc-event" data-kind={e.kind} onClick={()=>open(e.office,e.job)}>
        <span className="jc-dot" data-type={needsCheck(e)?'check':newlyListed(e)?'new':'update'}/>
        <span className="jc-event-copy"><span className="jc-event-head">{activities[e.kind]}
          {settings.period!==1 && <time>{shortDay(e.at)}</time>}</span>
          <strong>{m.fit.row.name} <span>· {m.office.city}</span></strong>
          {m.ad.requisition && <small>{titles[m.ad.title]} · {m.ad.requisition}</small>}
          {e.kind==='posted' && m.ad.posted && m.listing.lastMaterialAt===e.at && <small>{schedules[m.ad.schedule] && schedules[m.ad.schedule]+' · '}Posted {shortDay(m.ad.posted)}</small>}
          <ChangeLines event={e} compact/>
        </span><ChevronRight size={15}/>
        </button>
        <BookmarkButton book={book} id={e.office} job={e.job} name={m.fit.row.name}/>
      </div>)}
      {items.length>more?<button className="of-link" onClick={()=>reveal(more+15)}>Show {Math.min(items.length-more,15)} more changes <ChevronDown size={14}/></button>:
        more>2 && items.length>2?<button className="of-link" onClick={()=>reveal(2)}>Show fewer changes</button>:null}
      {group==='improved' && items!==updates && <small>A positive change in pay, mentoring or graduate eligibility. Check the other terms.</small>}
    </>}
  </section>
}
function ActiveFilters() {
  const {board:{settings:s,change,clear,count},prefs,show}=useFinder()
  const active=s.flags.filter(f=>!['class2027','grads'].includes(f))
  return <>
    <div className="jc-row jc-quick">
      <FlagChoice flag="class2027"/><FlagChoice flag="grads"/>
      <button className="jc-control" onClick={()=>show('job-filters')}><SlidersHorizontal size={15}/>Filters{count>0?' · '+count:''}</button>
    </div>
    {!!(count || prefs.home) && <div className="jc-row jc-applied">
      {!!prefs.home && <button onClick={()=>show('drive')}><CarFront size={13}/>{prefs.home} · {prefs.morning} out / {prefs.evening} back</button>}
      {active.map(k=><button key={k} onClick={()=>change({flags:chooseFlag(s,k)})}>{filters[k]}<X size={13}/></button>)}
      {s.practice!=='all' && <button onClick={()=>change({practice:'all'})}>{practices[s.practice]}<X size={13}/></button>}
      {!!s.minimum && <button onClick={()=>change({minimum:0})}>{minimumLabel(s)}<X size={13}/></button>}
      {!!s.radius && <button onClick={()=>change({radius:0})}>{s.radius} mi from {s.centerZip || prefs.home || 'missing ZIP'}<X size={13}/></button>}
      {!!count && <button onClick={clear}>Reset</button>}
    </div>}
  </>
}
function Order() {
  const {board:{settings:s,change},prefs,show}=useFinder()
  return <label className="jc-sort"><ArrowUpDown size={14}/><select aria-label="Sort ads" value={s.sort} onChange={e=>{
    const sort=e.target.value as Settings['sort']
    change({sort})
    if(sort==='commute' && !prefs.home) show('drive')
    if(sort==='distance' && !prefs.home && !s.centerZip) show('job-filters')
  }}>
    {Object.entries(sorts).map(([k,v])=><option key={k} value={k}>{v}</option>)}
  </select></label>
}
function Locations({rows}:{rows:Match[]}) {
  const {open,book,setHover,prefs}=useFinder()
  return <details className="jc-locations">
    <summary><MapPin size={15}/>{rows.length} more {rows.length===1?'office':'offices'} with similar terms <ChevronDown size={15}/></summary>
    <p>These ads share a careers page. Check each worksite separately.</p>
    {rows.map(m=><div key={m.ad.id} onMouseEnter={()=>setHover(m.ad.office)} onMouseLeave={()=>setHover('')}>
      <button onClick={()=>open(m.ad.office,m.ad.id)}>
        <strong>{m.fit.row.name} · {m.office.city}</strong>
        <span>{m.office.address} · {m.fit.row.zip}</span>
        {prefs.home && <span>{driveLabel(m.fit.drive)}</span>}
        {!!m.miles && <span>{m.miles.toFixed(1)} mi from ZIP center</span>}
      </button>
      <BookmarkButton book={book} id={m.ad.office} job={m.ad.id} name={m.fit.row.name}/>
    </div>)}
  </details>
}
function List({zip}:{zip:string}) {
  const {board:{settings:s,results,clear,count},prefs,apply,show}=useFinder()
  const {ranked,needs,fresh}=results
  const [limit,showLimit]=useState(12)
  const groups=groupLocations(ranked,s.sort)
  const {stale,receipt}=useJobs()
  const homeMissing=s.sort==='commute' && !prefs.home
  const originMissing=s.sort==='distance' && !s.centerZip && !prefs.home
  return <>
    <div className="jc-list-head"><h2>{ads(ranked.length)}{stale?' · Last known':''}</h2><Order/></div>
    {s.sort==='pay' && <button className="of-link" onClick={()=>show('job-filters')}>{s.basis==='advertised'?'Advertised minimum':'Guaranteed amount'} per {s.unit} · Edit</button>}
    {(homeMissing || originMissing) && <button className="of-link" onClick={()=>show(homeMissing?'drive':'job-filters')}>Choose a ZIP to sort by {homeMissing?'commute':'distance'}</button>}
    {!!ranked.length && <div className="jc-sub jc-caption">{!stale && fresh.length<ranked.length && 'Only '+fresh.length+' recently checked. '}Confirm availability and start dates. Pay ranges are advertised.</div>}
    {groups.slice(0,limit).map(([m,...more])=><div key={m.ad.id}>
      <Card match={m}/>{!!more.length && <Locations rows={more}/>}
    </div>)}
    {groups.length>limit && <button className="of-secondary of-more" onClick={()=>showLimit(limit+12)}><Plus size={15}/>More ads</button>}
    {!ranked.length && <section className="jc-empty">
      <h3>No matching ads</h3>
      <p>Some postings omit key details. An office may still be hiring.</p>
      {!!count && <button className="of-link" onClick={clear}>Clear job filters</button>}
      {!!(prefs.rules.length || prefs.home || prefs.setting!=='all' || prefs.newOnly || prefs.minIncome || prefs.maxIncome) &&
        <button className="of-link" onClick={()=>apply({...defaults,nearby:prefs.nearby,homes:prefs.homes})}>Clear area, drive &amp; practice choices</button>}
      <button className="of-link" onClick={()=>show('roles')}>Browse directory role mentions</button>
    </section>}
    {!!needs.length && <details className="jc-history-list">
      <summary>Past ads &amp; checks needed · {needs.length} <ChevronDown size={16}/></summary>
      {needs.map(m=><Card match={m} key={m.ad.id}/>)}
    </details>}
    {!zip && !prefs.nearby && !!receipt?.current.nearby &&
      <button className="of-link" onClick={()=>apply({...prefs,nearby:true})}>Include nearby ZIPs · {ads(receipt.current.nearby)} before filters <Plus size={15}/></button>}
    <button className="of-link jc-directory" onClick={()=>show('roles')}>Explore directory role mentions <ChevronRight size={15}/></button>
  </>
}
export function Dashboard({zip}:{zip:string}) {
  const {board,jobView,show,selectArea,index,screens,prefs}=useFinder()
  const {ready,loading}=useJobs()
  const area=index.byZip.get(zip)
  const screen=prefs.home?screens[prefs.home]:undefined
  const pending=!!prefs.home&&!screen?.times
  return <div className="jc-dashboard">
    <div className="jc-head">
      <Lakefront/>
      <div><h1>Daily Job Checks</h1><ReceiptNote/></div>
      <button className="jc-close" aria-label="Back to area recommendations" onClick={()=>jobView(false)}><X size={20}/></button>
    </div>
    {area && <div className="jc-area"><button onClick={()=>selectArea('')}><ArrowLeft size={15}/>All areas</button>
      <b>{area.name} · {area.zip}</b><span>{board.results.offices.size} with ads · {area.offices.length} listed</span></div>}
    {board.failed && <p className="jc-warning">Job preferences may disappear on reload.</p>}
    {pending && <p className="jc-warning">{screen?.error||'Estimating both drives…'} <button onClick={()=>show('drive')}>Edit commute</button></p>}
    {ready && !pending && <><Changes/><ActiveFilters/><List zip={zip}/></>}
    {!ready && !loading && <button className="of-link" onClick={()=>show('roles')}>Browse directory role mentions <ArrowUpRight size={15}/></button>}
  </div>
}
