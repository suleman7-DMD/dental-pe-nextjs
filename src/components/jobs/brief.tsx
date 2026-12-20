'use client'

import {useRef,useState} from 'react'
import {ArrowRight,CarFront,Check,ChevronLeft,ChevronRight,MapPin,RotateCcw,Sparkles} from 'lucide-react'
import {activities,advertised,schedules,titles} from '@/lib/jobs/facts'
import {sorts,within,type Match} from '@/lib/jobs/board'
import {type PickOfDay} from '@/lib/jobs/brief'
import {useFinder} from '../opportunities/context'
import {driveLabel} from '../opportunities/office'
import {BookmarkButton} from '../directory/office-list'
import {useJobs} from './feed'
import {shortDay} from './evidence'
import './brief.css'

// A small, scalable lakefront illustration. All colors are local and the
// drawing is decorative. It is independent of map tiles and office pins.
export function Lakefront() {
  return <svg className="jc-lake" viewBox="0 0 206 90" aria-hidden="true" fill="none">
    <circle cx="140" cy="44" r="44" fill="#ffd686" opacity=".10"/>
    <circle cx="140" cy="44" r="34" fill="#ffd686" opacity=".16"/>
    <circle cx="140" cy="44" r="25" fill="#ffda86"/>
    <path d="M76 27q4 0 6 3 2-3 6-3M183 13q4-1 7 2 2-4 6-4M91 17q3 0 4 2 1-2 4-2" stroke="#efecff" strokeLinecap="round" strokeWidth="1.4"/>
    <path fill="#8885dd" d="M16 75h19V61h9v-8h9v6h9v-9h6v-8h5v8h4v-8h7v6h8V33h9v34h8V47h10V35h8v21h7V45h8v18h23V36h10v15h17V30h9v30h5v16Z"/>
    <path fill="#514b9a" d="M27 73h24V54h8V39h11v25h4V53h8v3h4V38h5V27h5V15h7v9h5v20h6v15h6V48h9v17h7V54h13l4-30h11l5 35h8V48h11V30l5-5 5 5v17h8v27Z"/>
    <path d="M97 16V4m5 12V6m53 20V13m7 12V10" stroke="#bcb5fd" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M93 32v10m5-21v26m6-17v12m-41 2v5m6 7v6m110-10v6m17-24v10m-43 7 10-10-9-10m9 20-9-10 9-10" stroke="#ffdb92" opacity=".84" strokeDasharray="2 3" strokeWidth="1.5"/>
    <path d="M0 75h42V64h15v-9h9v14h7V59h6V45h10v26h4V58h7v12h5V52h9v8h11v-7h8v12h10V54h9v6h12V49h8v21h5V57h16V45h13v33H0Z" fill="#201e4c"/>
    <path d="M21 76h185M62 81h33m5 0h46m10 0h37M38 86h29m18 0h25m10 0h13m8 0h20m6 0h32" stroke="#beb8f8" strokeWidth="1.4" strokeLinecap="round" opacity=".64"/>
    <path d="M115 76h48m-31 5h18m-14 5h10" stroke="#ffda86" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}

export function useHighlights() {
  const {board,preview,prefs}=useFinder()
  return !!(prefs.goal==='job' && !preview && board.featured)
}
function Progress({count,total}:{count:number;total:number}) {
  const complete=count===total
  return <span className="jc-progress" role="status" data-complete={complete}>
    <span className="jc-meter" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" strokeWidth="2.6">
        <circle cx="11" cy="11" r="8.9" stroke="#d7e8e5"/>
        <circle cx="11" cy="11" r="8.9" stroke="currentColor" pathLength="1" strokeLinecap="round"
          strokeDasharray="1" strokeDashoffset={1-count/total} transform="rotate(-90 11 11)"/>
      </svg>
      {complete && <Check size={11} strokeWidth={3.5}/>}
    </span>
    {complete?'All explored':count+' of '+total+' explored'}
    {complete && <Sparkles size={14} aria-hidden="true"/>}
  </span>
}
const chicago=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric'})

function signal({match:m,update}:PickOfDay) {
  if(update) return activities[update.kind]
  if(m.flags.confirmed) return 'Confirmed open'
  if(m.flags.class2027) return 'Class of 2027'
  if(m.flags.grads) return 'New grads welcome'
  if(m.flags.mentorship) return 'Mentorship'
  if(m.flags.recent) return 'Posted this week'
  return 'Dentist ad'
}
function takeaway(m:Match,tag:string) {
  const a=m.ad
  if(a.newGrads==='no') return 'This ad excludes new graduates.'
  if(a.conflicts?.length) return 'Sources disagree. Check the terms directly.'
  const pay=a.compensation?.advertised
  const evidence=[
    m.flags.class2027?'Class of 2027':m.flags.grads?'New grads welcome':'',
    m.flags.site?'On-site mentor':m.flags.mentorship?'Mentorship':'',
    m.flags.paid?'Paid ownership path':m.info.growth?'Possible buy-in or partnership':m.flags.ownership?'Ownership path mentioned':'',
    pay?advertised(pay)+' advertised':'',
  ].filter(v=>v && v!==tag)
  if(evidence.length) return evidence.slice(0,2).join(' · ')
  if(!a.newGrads && !m.flags.class2027) return 'Ask if new graduates are eligible.'
  return 'Ask about a summer 2027 start.'
}

export function DailyBrief() {
  const {board,jobView,open,book,prefs,journal,setHover}=useFinder()
  const {receipt,now}=useJobs()
  const {position,picks,today,choose,results,settings}=board
  const {review}=journal.value
  const viewed=review?.day===today?review.ids:[]
  const count=picks.filter(p=>viewed.includes(p.match.ad.id)).length
  const pick=picks[position]
  const touch=useRef<{x:number;y:number}|null>(null)
  const [why,explain]=useState(false)
  if(!pick || !receipt) return null
  const {match:m}=pick
  const {ad:a,fit,office}=m
  const tag=signal(pick)
  const changeCount=results.updates.filter(u=>within(u.event.at,1,now)).length
  const last=receipt.run.researchAt
  const status=!within(last,1,now)?'Checked '+chicago.format(new Date(last)):
    !changeCount?'No changes today':changeCount===1?'1 change today':changeCount+' changes today'
  function step(delta:number) {
    const next=picks[(position+delta+picks.length)%picks.length]
    choose(next.match.ad.id)
    setHover('')
  }
  return <section className="jc-brief" aria-label="Your daily picks">
    <button className="jc-banner" aria-label="Daily Job Checks" onClick={()=>jobView(true)}>
      <Lakefront/>
      <span className="jc-banner-title">Daily Job Checks <ArrowRight size={19}/></span>
      <span className="jc-banner-note">View {results.fresh.length} {results.fresh.length===1?'ad':'ads'}{board.count||prefs.home||prefs.rules.length?' in search':prefs.nearby?' incl. nearby':' in core ZIPs'} · {status}</span>
    </button>
    <div className="jc-spot" onTouchStart={event=>{
      const t=event.touches[0]
      touch.current=event.touches.length===1?{x:t.clientX,y:t.clientY}:null
    }} onTouchEnd={event=>{
      const t=event.changedTouches[0],start=touch.current
      touch.current=null
      if(!start || !t || picks.length===1) return
      const x=t.clientX-start.x,y=t.clientY-start.y
      if(Math.abs(x)>54 && Math.abs(x)>Math.abs(y)*1.8) step(x>0?-1:1)
    }} onTouchCancel={()=>{touch.current=null}} onKeyDown={event=>{
      if(event.key==='ArrowLeft'||event.key==='ArrowRight') {
        event.preventDefault()
        step(event.key==='ArrowRight'?1:-1)
      }
    }}>
      <div className="jc-spot-top">
        <span className="jc-locator"><MapPin size={15}/><span>{office.city || fit.row.zip}{office.city==='Chicago'?' '+fit.row.zip:''} <span>·</span> {tag}</span></span>
        <button className="jc-help" onClick={()=>explain(!why)} aria-expanded={why} aria-label="How daily picks work">
          <Progress count={count} total={picks.length}/>
        </button>
      </div>
      {why && <div className="jc-explain">
        {settings.sort==='match'?'A new or improved ad can lead, followed by strong matches from different areas or sources when available.':
          'In your chosen order, '+sorts[settings.sort].toLowerCase()+'.'} One ad per office. Open or save a pick to mark it explored. This resets at midnight in Chicago and stays in this browser.
      </div>}
      <div className="jc-spot-content" aria-live="polite" aria-atomic="true">
        <button className="jc-spot-name" onClick={()=>open(a.office,a.id)}
          onMouseEnter={()=>setHover(a.office)} onMouseLeave={()=>setHover('')} onFocus={()=>setHover(a.office)} onBlur={()=>setHover('')}>
          {fit.row.name}{viewed.includes(a.id) && <Check size={17} aria-label="Explored"/>}
        </button>
        <div className="jc-spot-role">{[titles[a.title],schedules[a.schedule],a.posted?'Posted '+(a.posted.slice(0,4)===today.slice(0,4)?chicago.format(new Date(a.posted+'T12:00:00Z')):shortDay(a.posted)):'Checked '+chicago.format(new Date(m.listing.observedAt))].filter(Boolean).join(' · ')}</div>
        <p>{takeaway(m,tag)}</p>
        {prefs.home && <div className="jc-spot-trip"><CarFront size={15}/>{driveLabel(fit.drive)} · No traffic data</div>}
        {!within(last,1,now) && <small>Waiting for today’s check. Last run {shortDay(last)}.</small>}
      </div>
      <div className="jc-spot-footer">
        <button className="jc-view" onClick={()=>open(a.office,a.id)}>Details <ArrowRight size={15}/></button>
        <BookmarkButton book={book} id={a.office} job={a.id} name={fit.row.name} label/>
        {picks.length>1 && <div className="jc-pager">
          <button aria-label="Previous pick" onClick={()=>step(-1)}><ChevronLeft size={18}/></button>
          <span className="jc-dots"><span className="sr-only">Pick {position+1} of {picks.length}</span>
            {picks.map((p,i)=><i key={p.match.ad.id} data-current={i===position}/>)}</span>
          <button aria-label="Next pick" onClick={()=>step(1)}>{position===picks.length-1?<RotateCcw size={16}/>:<ChevronRight size={18}/>}</button>
        </div>}
      </div>
    </div>
  </section>
}
