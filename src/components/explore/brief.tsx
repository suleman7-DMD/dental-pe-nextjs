'use client'

import {useState,type ReactNode} from 'react'
import {ArrowRight,ArrowUpRight,BriefcaseBusiness,Building2,Compass,ChevronDown,ChevronRight,KeyRound,MapPin,MoveRight,ScanLine,TrendingUp,Waypoints,X} from 'lucide-react'
import {number} from '@/lib/directory/markets'
import {compact,equity,qty,shortName,storyLabels,type Kind,type Story,type overview} from '@/lib/explore/insights'
import {lenses,type AdMap,type Dot,type Inventory,type Lens,type Point} from '@/lib/explore/model'
import {bookmarks} from '@/lib/explore/viewport'
import {useFinder} from '../opportunities/context'
import type {Region} from '@/lib/opportunities/recommend'

const meanings={buy:'Offices that mention a path to equity. Check the terms before treating it as available.',
  work:'Offices with freshly checked dentist ads. Check the role and eligibility with each practice.',
  space:'More residents per office inside the ZIP and within four miles, even allowing for an extra office. Patient demand can vary.',
  cluster:'More listed offices per resident than typical at both scales. More employers to approach can mean more competition.',
  shift:'Residents per office inside a ZIP compared with the four-mile area. The comparison flips across the regional midpoints.',
  mix:'Locations with matching evidence or an unusual share of a trait. Documentation varies by office.'}
const icons={buy:KeyRound,work:BriefcaseBusiness,cluster:Building2,space:TrendingUp,shift:Waypoints,mix:ScanLine}
type Totals=ReturnType<typeof overview>

export function Brief({totals:t,inventory:data,lens,jobNote,discover,clear,choose,filtering,ads,visible,list,shift,personal}:{
  personal:ReactNode
  totals:Totals;inventory:Inventory;lens:Lens;jobNote:string;discover:(kind?:Kind)=>void;clear:()=>void;choose:(k:Lens)=>void;filtering:boolean
  ads:AdMap;visible:Dot[];list:(dots:Dot[])=>void;shift:(bounds?:Point[])=>void
}) {
  const {date,show,jobView}=useFinder()
  const day=date?new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):''
  const narrowed=filtering||data.chosen
  const jump=<label className="xp-shortcuts">Jump to<ChevronDown size={14}/>
    <select aria-label="Zoom to region" value="" onChange={e=>shift(bookmarks.find(b=>b.label===e.target.value)?.bounds)}>
      <option value="" disabled>Jump to</option><option>Chicagoland</option>
      {bookmarks.map(b=><option key={b.label}>{b.label}</option>)}
    </select></label>
  if(visible.length!==data.dots.length) {
    const subset=narrowed?visible.filter(d=>d.highlight):visible
    const roles=subset.reduce((n,d)=>n+(ads.get(d.row.id)?.length||0),0)
    const buy=subset.filter(d=>equity(d.row)).length
    return <section className="xp-brief xp-view xp-glass" aria-label="Map extent">
      <button className="xp-view-results" disabled={!subset.length} title="Show these offices" onClick={()=>list(subset)}>
        <strong>{narrowed?number(subset.length)+' of '+qty(visible.length,'office'):qty(subset.length,'office')} in view<ChevronRight size={14}/></strong>
        <span>{!jobNote&&qty(roles,'ad')+' · '}{qty(buy,'buy-in mention')}</span>
      </button>
      <div className="xp-brief-nav">
        <button onClick={()=>shift()}>All Chicagoland</button>{jump}
        <button className="xp-local-tour" aria-label="Explore highlights" title="Explore highlights" onClick={()=>discover()}><Compass size={15}/></button>
      </div>
      {personal}
      {narrowed&&<button className="xp-link" onClick={clear}><X size={13}/>Clear filters</button>}
    </section>
  }
  const title=narrowed?'Matching offices':lenses[lens].title
  const offers=lens==='hiring'&&!jobNote
  const count=narrowed?data.lit:offers?t.ads:lens==='ownership'?t.paths:lens==='overview'||lens==='market'||lens==='hiring'?t.mapped:data.lit
  const noun=narrowed?'matches':offers?'job ads':lens==='ownership'?'buy-in mentions':'offices'
  const sub=narrowed?'Highlighted out of '+number(t.mapped)+' mapped offices':
    lens==='hiring'?jobNote||qty(t.officesWithAds,'office')+' · '+t.grad+' ads welcome new grads':
    lens==='ownership'?qty(t.programs,'group program lead')+' · Verify terms':
    lens==='compare'?'With either documented trait':
    lens==='overview'||lens==='market'?compact(t.population)+' residents across '+number(t.areas)+' ZIPs':
      'With evidence · '+number(t.mapped)+' total offices'
  return <section className="xp-brief" aria-label="Regional totals">
    <button className="xp-brief-label" onClick={()=>show('about')} title="About the directory and its sources"><i/>{title}{day&&<time>{day}</time>}</button>
    <h1><span>{number(count)}</span> {count===1?noun==='matches'?'match':noun.slice(0,-1):noun}</h1>
    <p>{sub}</p>
    {offers&&!narrowed&&<>
      {!!t.nearby&&<small>Includes {qty(t.nearby,'ad')} in nearby ZIPs</small>}
      <button className="xp-brief-reset" onClick={()=>jobView(true)}>Daily Job Checks<ArrowUpRight size={13}/></button>
    </>}
    {narrowed?<button className="xp-brief-reset" onClick={clear}><X size={14}/>Clear filters</button>:
      lens==='overview'?<div className="xp-quick">
        <button data-kind="work" onClick={()=>choose('hiring')} title={jobNote||'Highlight offices with job ads'}><i/>{jobNote?(jobNote.startsWith('Checking')?'Checking ads…':'Check ads'):qty(t.ads,'job ad')}</button>
        <button data-kind="buy" onClick={()=>choose('ownership')}><i/>{qty(t.paths,'buy-in mention')}</button>
      </div>:null}
    <div className="xp-brief-nav">
      <button className="xp-brief-next" onClick={()=>discover()}><span>Explore highlights</span><ArrowRight size={15}/></button>{jump}
    </div>
    {personal}
  </section>
}
export function Discover({all,initial,visit,close,jobNote,local}:{
  local:()=>void;all:Story[];initial:Kind;visit:(r:Region)=>void;close:()=>void;jobNote:string
}) {
  const [kind,pick]=useState<Kind>(initial)
  const {jobView}=useFinder()
  const shown=all.filter(t=>t.kind===kind)
  const Icon=icons[kind]
  return <section className="xp-key xp-discovery xp-glass" aria-label="Market highlights">
    <div className="xp-head">
      <div className="xp-panel-name"><Waypoints size={17}/><strong>ZIP highlights</strong></div>
      <button className="xp-link" onClick={local}>Market tours<ArrowUpRight size={13}/></button>
      <button className="xp-icon" aria-label="Close highlights" onClick={close}><X size={17}/></button>
    </div>
    <div className="xp-key-body">
      <div className="xp-checks">{(Object.keys(storyLabels) as Kind[]).filter(k=>all.some(t=>t.kind===k)||k===kind).map(k=>
        <button key={k} aria-pressed={kind===k} onClick={()=>pick(k)}>{storyLabels[k]}</button>
      )}</div>
      <p className="xp-info">{kind==='work'&&jobNote?jobNote:meanings[kind]}</p>
      {kind==='work'&&<button className="xp-link" onClick={()=>jobView(true)}>Daily Job Checks<ArrowUpRight size={14}/></button>}
      <div className="xp-story-list">
        {shown.map(s=><button key={s.area.zip} className="xp-story" data-kind={s.kind} onClick={()=>visit(s.area)}>
          <span><Icon size={15}/><strong>{shortName(s.area)}</strong><small>{s.area.zip}</small><ChevronRight size={14}/></span>
          <b>{s.title}{s.kind==='space'?' · 4 mi':''}</b>
          <p>{s.why}</p>
        </button>)}
      </div>
      {!shown.length&&<p className="xp-info">No matching areas in this view. Try another pattern or clear filters.</p>}
    </div>
  </section>
}
export function GuidePrompt({open,preview}:{open:()=>void;preview?:Story}) {
  return <button className="xp-guide-prompt xp-glass" onClick={open} aria-label="Area guide" aria-expanded="false">
    <i><MapPin size={18}/></i>
    <span><strong>Area guide</strong><small>Hover a point · Click to pin</small>
      <b>{preview?'Hold any map point':'Hold a point to explore'}</b></span>
    <MoveRight size={16}/>
  </button>
}
