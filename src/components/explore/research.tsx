'use client'

import {useCallback,useEffect,useMemo,useState} from 'react'
import {ArrowUpRight,BookmarkCheck,BriefcaseBusiness,ChartNoAxesCombined,Check,ChevronRight,Compass,History,KeyRound,MapPin,Newspaper,X} from 'lucide-react'
import {stages} from '@/lib/directory/shortlist'
import {calendar} from '@/lib/jobs/board'
import {activities} from '@/lib/jobs/facts'
import {adDate,mentorship,paths} from '@/lib/explore/assessment'
import {BRIEF_KEY,digest,directoryState,readBrief,roleState,type Bulletin,type Snapshot} from '@/lib/explore/briefing'
import {themes,type Stop,type Stops,type Theme} from '@/lib/explore/discovery'
import {overview,qty,shortName} from '@/lib/explore/insights'
import {siteKey} from '@/lib/explore/study'
import type {AdMap} from '@/lib/explore/model'
import {useFinder} from '../opportunities/context'
import {useJobs} from '../jobs/feed'

// Keep the review watermark in the browser. A bad refresh or a partial job
// check must never promote missing records into a new comparison baseline.
export function useReview(jobNote:string) {
  const {index,notebook,journal,book,stale,board:{today}}=useFinder()
  const {pairs,mismatches,now}=useJobs()
  const [before,read]=useState<Snapshot>()
  const [ready,enable]=useState(false)
  const [failed,error]=useState(false)
  const hold=jobNote || (mismatches?'Some ad links need verification. Job changes are paused.':'')
  const directory=useMemo(()=>directoryState(index),[index])
  const current=useMemo<Snapshot>(()=>({version:1,date:today,directory,ads:hold?undefined:roleState(pairs,today)}),[today,directory,hold,pairs])
  const save=useCallback((s:Snapshot)=>{
    read(s)
    try {localStorage.setItem(BRIEF_KEY,JSON.stringify(s));error(false)}catch{error(true)}
  },[])
  useEffect(()=>{
    function restore(e?:StorageEvent) {
      if(e?.key && e.key!==BRIEF_KEY)return
      try {read(readBrief(localStorage.getItem(BRIEF_KEY)))}
      catch {error(true)}
      enable(true)
    }
    restore()
    window.addEventListener('storage',restore)
    return ()=>window.removeEventListener('storage',restore)
  },[])
  useEffect(()=>{
    if(!ready||stale)return
    if(!before)save(current)
    else if(!before.ads&&current.ads)save({...before,ads:current.ads})
  },[ready,before,current,save,stale])
  const changes=useMemo(()=>!before||stale?[]:digest(before,current,index,pairs,book.ids,journal.value.areas,notebook.watches,now),
    [before,current,index,pairs,book.ids,journal.value.areas,notebook.watches,stale,now])
  return {before,changes,ready,failed,hold,review:()=>{if(!stale)save({...current,ads:current.ads??before?.ads})}}
}
type Review=ReturnType<typeof useReview>

export function BriefButton({review,open}:{review:Review;open:()=>void}) {
  const {notebook,index}=useFinder()
  const count=review.changes.length
  const tracked=useMemo(()=>new Set(index.regions.filter(r=>r.market.population&&!r.market.postal).map(r=>r.zip)),[index])
  const seen=notebook.visits.filter(v=>tracked.has(v.zip)).length
  return <button className="xp-my-brief" data-unread={!!count} aria-label="My market brief" onClick={open}>
    <Newspaper size={14}/><strong>My brief</strong>
    <span>{count?qty(count,'update'):seen?seen+' of '+tracked.size+' ZIPs':'Start exploring'}</span>
    <ChevronRight size={13}/>
  </button>
}
const types={
  saved:{icon:BookmarkCheck,name:'Saved'},
  area:{icon:MapPin,name:'Area'},
  hiring:{icon:BriefcaseBusiness,name:'Job ad'},
  equity:{icon:KeyRound,name:'Equity'},
  market:{icon:ChartNoAxesCombined,name:'Market'},
}
const date=(s:string)=>new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const screens=['Updates','Watchlist','History'] as const
type Tab=typeof screens[number]
type Props={
  review:Review;tours:Stops;ads:AdMap;go:(zip:string)=>void;stop:(s:Stop)=>void;list:(ids:string[])=>void
  close:()=>void;history:boolean;mapHistory:(show:boolean)=>void
}
export function Research({review,tours,ads,go,stop,list,close,history,mapHistory}:Props) {
  const {index,book,board,notebook,stale,journal,show,open,revisit,jobView}=useFinder()
  const {events,byId}=useJobs()
  const {before,changes,hold}=review
  const [section,pick]=useState<Tab>('Updates')
  const [limit,more]=useState(6)
  const [clear,ask]=useState(false)
  const [filter,narrow]=useState<Bulletin['kind']>()
  const {visits,watches}=notebook
  const {areas}=journal.value
  const tracked=new Set(index.regions.filter(r=>r.market.population&&!r.market.postal).map(r=>r.zip))
  const totals=overview(index,ads)
  const visited=visits.filter(v=>tracked.has(v.zip))
  const seen=new Map(visited.map(v=>[v.zip,v.days]))
  const progress=visited.length,all=tracked.size
  const recent=visited.slice(0,section==='History'?limit:2)
  const remaining=visited.length-recent.length
  const updates=changes.filter(n=>!filter||n.kind===filter)
  const kindList=Object.keys(types) as Bulletin['kind'][]
  const focusIds=Array.from(new Set(updates.flatMap(n=>n.office?[n.office]:n.ids??[]))).filter(id=>index.byId.get(id)?.point)
  const actions=changes.filter(n=>n.kind==='hiring'&&n.newAd).length

  function item(n:Bulletin,i:number) {
    const {icon:Icon,name}=types[n.kind]
    const w=n.watch&&watches.find(w=>siteKey(w)===n.watch)
    const click=n.office?()=>open(n.office!,n.job):n.zip?()=>go(n.zip!):w?()=>revisit(w):
      n.ids?.some(id=>index.byId.get(id)?.point)?()=>list(n.ids!):undefined
    const affected=n.kind==='area'?n.ids?.filter(id=>index.byId.get(id)?.point):undefined
    return <div key={i} className="xp-bulletin"><button className="xp-notice" disabled={!click} onClick={click}>
      <span><Icon size={13}/>{name}{n.office&&book.ids.has(n.office)&&n.kind!=='saved'?' · Saved':''}{click&&<ArrowUpRight size={13}/>}</span>
      <strong>{n.title}</strong><p>{n.detail}</p>
    </button>
      {!!affected?.length&&<button className="xp-link" onClick={()=>list(affected)}>See {qty(affected.length,'affected office')}<ChevronRight size={13}/></button>}
    </div>
  }

  const shortlist=Array.from(book.ids).flatMap(id=>{
    const r=index.byId.get(id)
    if(!r||book.stages[id]==='closed')return []
    const links=ads.get(id),job=links?.find(p=>book.jobs[id]?.ids.includes(p.listing.ad.id))??links?.[0]
    const equity=paths(r,ads)
    const detail=[book.stages[id]&&stages[book.stages[id]],job?'Checked ad':'',equity?'Equity mention':'',
      mentorship(r,ads)?'Mentoring':''].filter(Boolean).join(' · ')
    return [{id,rank:4*Number(!!job)+2*Number(equity)+Number(!!book.stages[id]),title:r.name,job:job?.listing.ad.id,
      detail:(detail||'Review the office record')+(job?' · '+adDate(job.listing):'')}]
  }).sort((a,b)=>b.rank-a.rank)
  const today=board.today
  const latest=hold?[]:events.filter(e=>calendar(e.at)===today && e.kind!=='baseline' && byId.has(e.job)).slice(0,3)
  const ideas:Stop[]=[]
  const options:Theme[]=['commute','training','hiring','growth','equity','contrast','families','affluent','borders','handoff','independent','teams','workplace','outward']
  // Rotate a shortlist daily while preferring places with fewer visits.
  const offset=Math.floor(Date.parse(today)/86400000)%options.length
  for(const key of [...options.slice(offset),...options.slice(0,offset)]) {
    const pool=tours[key].filter(t=>t.site.zip&&(seen.get(t.site.zip)??0)<2&&!ideas.some(s=>s.site.zip===t.site.zip))
    const candidate=pool.find(t=>!seen.has(t.site.zip))??pool[0]
    if(candidate)ideas.push(candidate)
    if(ideas.length>=3)break
  }
  const empty=!shortlist.length&&!areas.length&&!watches.length
  const showRecent=section==='History'||section==='Updates'
  return <section className="xp-key xp-glass xp-research" aria-label="My market brief">
    <div className="xp-head">
      <div className="xp-panel-name"><Newspaper size={17}/><strong>My market brief</strong></div>
      <span>{date(today)}</span>
      <button className="xp-icon" onClick={close} aria-label="Close brief"><X size={16}/></button>
    </div>
    <div className="xp-tabs" role="group" aria-label="Brief sections">
      {screens.map(t=><button key={t} aria-pressed={t===section} onClick={()=>{pick(t);more(6);ask(false);mapHistory(t==='History')}}>{t}</button>)}
    </div>
    <div key={section} className="xp-key-body">
      {review.failed&&<p className="xp-error">Browser storage unavailable. Your review may disappear on reload.</p>}
      {section==='Updates'&&<>
        <div className="xp-review">
          <h3>{stale?'Waiting for a fresh directory':changes.length?qty(changes.length,'update'):
            !before?'Checking the directory…':before.date===today?'Up to date today':'No changes since review'}</h3>
          {before&&!stale&&<p>Compared with {date(before.date)}{before.ads&&before.ads.date!==before.date?' · Ads since '+date(before.ads.date):''}.
            {changes.length>0?' '+qty(actions,'newly seen ad')+'.':' Market changes will collect here until you mark them reviewed.'}</p>}
          {hold&&<p>{hold}</p>}
          {!stale&&!hold&&!changes.length&&<div className="xp-pulse">
            <strong>{qty(totals.ads,'checked ad')}</strong><span>{totals.grad} welcome new grads</span>
            <strong>{qty(totals.paths,'equity mention')}</strong><span>Verify local terms</span>
          </div>}
        </div>
        {changes.length>0&&<>
          <div className="xp-checks">{kindList.map(k=>{
            const n=changes.filter(c=>c.kind===k).length
            return n?<button key={k} aria-pressed={filter===k} onClick={()=>{narrow(k===filter?undefined:k);more(6)}}>{types[k].name} · {n}</button>:null
          })}</div>
          {focusIds.length>1&&<button className="xp-link" onClick={()=>list(focusIds)}>
            <MapPin size={14}/>Map {qty(focusIds.length,'office')} in these updates</button>}
          {updates.slice(0,limit).map(item)}
          {updates.length>limit&&<button className="xp-link" onClick={()=>more(limit+10)}>More changes <ChevronRight size={14}/></button>}
          <button className="xp-alt xp-reviewed" onClick={()=>{review.review();narrow(undefined)}}><Check size={14}/>Mark all {changes.length} reviewed</button>
        </>}
        {!!latest.length&&<><h3>Today’s ad activity</h3>
          {latest.map((e,i)=>item({kind:'hiring',title:index.byId.get(e.office)?.name||'Job ad',detail:activities[e.kind]+' · '+adDate(byId.get(e.job)!.listing),office:e.office,job:e.job},i))}
        </>}
        <button className="xp-link xp-job-checks" onClick={()=>jobView(true)}>Daily Job Checks <ArrowUpRight size={14}/></button>
      </>}
      {section!=='History'&&<>
        {(!!shortlist.length||section==='Watchlist')&&<h3>Worth revisiting</h3>}
        {shortlist.slice(0,section==='Watchlist'?limit:1).map((v,i)=>item({...v,office:v.id,kind:'saved'},i))}
        {section==='Watchlist'&&<>
          {shortlist.length>limit&&<button className="xp-link" onClick={()=>more(limit+10)}>More saved offices</button>}
          {empty&&<p className="xp-info">Save an office or ZIP, or use the bookmark in a point’s Area Guide to track a custom boundary.</p>}
          {watches.map(w=><button key={siteKey(w)} className="xp-resume" onClick={()=>revisit(w)}>
            <MapPin size={15}/><span><strong>{w.title}</strong><small>{w.note||'Watched location'}</small></span><ChevronRight size={14}/></button>)}
          {areas.map(zip=><button key={zip} className="xp-resume" disabled={!index.byZip.has(zip)} onClick={()=>go(zip)}>
            <BookmarkCheck size={15}/><strong>{index.byZip.get(zip)?.name||'Saved ZIP'} · {zip}</strong><ChevronRight size={14}/></button>)}
          <button className="xp-link" onClick={()=>show('saved')}>All saved items <ArrowUpRight size={14}/></button>
          <p className="xp-caption">Watch updates compare directory pins and linked ads inside your saved boundaries. A permit, opening or affiliation can predate its appearance here.</p>
        </>}
      </>}
      {showRecent&&<>
        <div className="xp-progress">
          <span><History size={15}/><b>{progress} of {all} ZIPs</b> explored</span>
          <progress value={progress} max={all||1} aria-label="ZIPs explored"/>
        </div>
        {section==='History'&&<>
          <button className="xp-link" aria-pressed={history} onClick={()=>mapHistory(!history)}>{history?'Hide visit map':'Show visit map'}</button>
          <p className="xp-caption">Indigo marks ZIPs you’ve pinned. Darker areas indicate more days explored. Only ZIPs and public office IDs enter this history.</p>
        </>}
        {recent.length>0&&<h3>Pick up where you left off</h3>}
        {recent.map(v=><button className="xp-resume" key={v.zip} onClick={()=>v.office&&index.byId.get(v.office)?.point?list([v.office]):go(v.zip)}>
          <History size={14}/><span><strong>{v.office&&index.byId.get(v.office)?.name||shortName(index.byZip.get(v.zip)!)}</strong>
          <small>{v.zip} · {v.day===today?'Today':date(v.day)} · {qty(v.days,'day')}</small></span><ChevronRight size={14}/></button>)}
        {section==='History'&&remaining>0&&<button className="xp-link" onClick={()=>more(limit+15)}>Show more · {remaining} left</button>}
        {ideas.length>0&&<h3>Places to get to know</h3>}
        {ideas.map(s=><button key={s.id} className="xp-resume" onClick={()=>stop(s)}><Compass size={16}/>
          <span><strong>{s.name} · {s.site.zip}</strong><small>{seen.has(s.site.zip)?'One day explored':'Unvisited'} · {themes[s.kind].name}</small>
          <small>{s.metric}</small></span><ChevronRight size={14}/></button>)}
        {section==='History'&&!!progress&&(clear?<div className="xp-info">Clear ZIP history? Watches and notes will stay.
          <div className="xp-checks"><button onClick={()=>ask(false)}>Cancel</button>
          <button onClick={()=>{notebook.clearHistory();ask(false)}}>Clear history</button></div></div>:
          <button className="xp-link" onClick={()=>ask(true)}>Clear exploration history</button>)}
      </>}
      <p className="xp-caption">Personal to this browser. Changes reflect records available here. Job checks can miss openings. Confirm terms directly.</p>
    </div>
  </section>
}
