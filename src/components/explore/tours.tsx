'use client'

import {ArrowLeft,ArrowRight,ArrowUpRight,BriefcaseBusiness,Building2,ChartNoAxesCombined,ChevronDown,ChevronLeft,ChevronRight,Compass,GraduationCap,HandCoins,Home,KeyRound,MapPinned,Network,Route,Scale,Signpost,Sprout,UsersRound,X} from 'lucide-react'
import {themes,type Stop,type Stops,type Theme} from '@/lib/explore/discovery'
import {isLayer,layers} from '@/lib/explore/layers'
import {number} from '@/lib/directory/markets'
import type {Dot} from '@/lib/explore/model'

export const tourIcons={affluent:HandCoins,growth:Sprout,families:UsersRound,borders:Signpost,contrast:Scale,workplace:Building2,outward:Route,sparse:Home,teams:Building2,independent:KeyRound,dso:Network,openings:ChartNoAxesCombined,equity:KeyRound,hiring:BriefcaseBusiness,training:GraduationCap,handoff:BriefcaseBusiness,commute:Route}
export function tone(k:Theme) {
  return k==='affluent'||k==='growth'||k==='families'?'garden':k==='equity'||k==='handoff'||k==='independent'?'buy':
    k==='training'||k==='hiring'||k==='commute'?'work':k==='borders'||k==='sparse'||k==='contrast'?'space':'cluster'
}
type TourProps={
  all:Stops;kind:Theme;select:(key:Theme)=>void;open:(t:Stop)=>void;close:()=>void;zips:()=>void;jobNote:string
  failed:boolean;loading:boolean;retry:()=>void;count:number;filtered:boolean
}
const menus:{name:string;items:Theme[]}[]=[
  {name:'Residential demand',items:['affluent','growth','families','borders','contrast','workplace','outward','sparse','teams']},
  {name:'Practice landscape',items:['independent','dso','openings']},
  {name:'Career & ownership',items:['hiring','equity','training','handoff','commute']},
]
export function MarketTours({all,kind,select,open,close,zips,jobNote,failed,loading,retry,count,filtered}:TourProps) {
  const theme=themes[kind],Icon=tourIcons[kind]
  const layer=isLayer(theme.shade)?layers[theme.shade]:undefined
  const list=all[kind],local=menus[0].items.includes(kind)||kind==='independent'||kind==='dso'||kind==='hiring'
  return <section aria-label="Market tours" className="xp-key xp-glass xp-tours" data-kind={tone(kind)}>
    <div className="xp-head">
      <div className="xp-panel-name"><Compass size={17}/><strong>Market tours</strong></div>
      <button className="xp-link" onClick={zips}>ZIP highlights <ArrowUpRight size={14}/></button>
      <button className="xp-icon" aria-label="Close highlights" onClick={close}><X size={17}/></button>
    </div>
    <div className="xp-tour-menu">
      <label><Icon size={17}/><strong>{theme.name}</strong><ChevronDown size={16}/>
        <select aria-label="Discovery pattern" value={kind} onChange={e=>select(e.target.value as Theme)}>
          {menus.map(g=><optgroup key={g.name} label={g.name}>{g.items.map(k=><option key={k} value={k}>{themes[k].name} · {all[k].length}</option>)}</optgroup>)}
        </select>
      </label>
      <div className="xp-tour-chips">
        {(['affluent','growth','contrast','equity','training'] as const).map(k=>
          <button key={k} aria-pressed={k===kind} onClick={()=>select(k)}>{k==='affluent'?'Income':k==='growth'?'Growth':k==='equity'?'Equity':k==='training'?'Jobs':'Same ZIP'}</button>)}
      </div>
    </div>
    <div key={kind} className="xp-key-body">
      <h3>{theme.headline}</h3>
      <p className="xp-info">{theme.rule}</p>
      {layer&&<div className="xp-tour-scale">
        <strong>{layer.short} · 3 mi</strong><span>{layer.labels[0]}</span>
        <i style={{background:'linear-gradient(90deg,'+layer.colors.join(',')+')'}}/>
        <span>{layer.labels[2]}</span>
      </div>}
      {local&&loading&&<p role="status" className="xp-info">Reading neighborhood samples…</p>}
      {local&&failed&&<p className="xp-error">Census data unavailable. <button className="xp-link" onClick={retry}>Retry</button></p>}
      {jobNote&&(!local||kind==='hiring')&&<p className="xp-info">{jobNote}</p>}
      {filtered&&<p className="xp-caption">Tours use all offices. Your filters still highlight matching dots.</p>}
      {list.length>0?<div className="xp-tour-cards">
        {list.map((s,i)=><button key={s.id} onClick={()=>open(s)} aria-label={'Explore '+s.name+' · '+s.site.zip}>
          <span><b>{i+1}</b><strong>{s.name}</strong><small>{s.site.zip}</small><ArrowUpRight size={14}/></span>
          <em>{s.metric}</em><p>{s.reason}</p>
        </button>)}
      </div>:!loading&&!failed&&<p className="xp-invite">{kind==='commute'?'Set a home and choose Reachable in Drive time to screen both legs.':'No areas meet this evidence threshold. Try another pattern.'}</p>}
      {local&&count>0&&<p className="xp-caption">Scanned {number(count)} overlapping three-mile areas, spaced about half a mile apart. The shortlist favors distinct places. A stress test subtracts the population margin and adds one office. Typical values are medians across comparable samples.</p>}
    </div>
    {list.length>0&&<div className="xp-panel-foot">
      <button className="xp-primary" onClick={()=>open(list[0])}>Start tour · {list.length} {list.length===1?'stop':'stops'}<ArrowRight size={15}/></button>
    </div>}
  </section>
}

export function TourStep({items,current,open,back,results,list}:{items:Stop[];current:Stop;open:(t:Stop)=>void;back:()=>void;results:Dot[];list:(dots:Dot[])=>void}) {
  const idx=items.indexOf(current)
  return <div className="xp-step" data-kind={tone(current.kind)}>
    <div>
      <button className="xp-link" onClick={back}><ArrowLeft size={14}/>{themes[current.kind].name}</button>
      <span>{idx+1} / {items.length}</span>
      <button className="xp-icon" disabled={items.length<2} aria-label="Previous tour stop" onClick={()=>open(items[(idx+items.length-1)%items.length])}><ChevronLeft size={15}/></button>
      <button className="xp-icon" disabled={items.length<2} aria-label="Next tour stop" onClick={()=>open(items[(idx+1)%items.length])}><ChevronRight size={15}/></button>
    </div>
    <b><MapPinned size={14}/>{current.metric}</b>
    <p className="xp-info">{current.reason}</p>
    {results.length>0&&<button className="xp-link" onClick={()=>list(results)}>{results.length===1?'View office evidence':'See '+results.length+' supporting offices'}<ChevronRight size={13}/></button>}
  </div>
}
