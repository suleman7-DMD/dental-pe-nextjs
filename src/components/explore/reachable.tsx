'use client'

import {useState} from 'react'
import {ArrowUpRight,Check,ChevronRight,Home,MapPin,Scale,X} from 'lucide-react'
import {useFinder} from '../opportunities/context'
import {both,duration,durationDelta,segments,type Scenario,type Segment,type reachable} from '@/lib/explore/reach'
import {currentTrip,totals,type Trip} from '@/lib/explore/drive'
import type {Dot} from '@/lib/explore/model'
import {qty} from '@/lib/explore/insights'

export type ReachProps={
  results:ReturnType<typeof reachable>;select:(d:Dot)=>void;jobNote:string;clear:()=>void
}
export function Reachable({trip,place,select,results,jobNote,clear,change}:ReachProps&{
  trip:Trip;place:()=>void;change:(t:Trip)=>void
}) {
  const {planner:p}=useFinder()
  const {limits,limit,category,select:pick,problem,travel,road,schedule}=p
  const [take,show]=useState(6)
  const view=results.output[category]
  const sample=trip.home.example
  const options=Array.from(new Set([...Array.from({length:12},(_,i)=>5*i+5),limits.out,limits.back])).sort((a,b)=>a-b)
  return <div className="xp-reach">
    <button className="xp-home-line" onClick={place}><Home size={15}/>
      <span>{sample?'Place your home pin':trip.home.label}</span><MapPin size={14}/></button>
    {sample?<p className="xp-info">Choose your home on the map or search for a ZIP, street with ZIP or coordinates to check both drives to every office.</p>:<>
      <div className="xp-limits">
        {(['out','back'] as const).map(k=><label key={k}>{k==='out'?'To work':'Return'}
          <select aria-label={k==='out'?'Outbound limit':'Return limit'} value={limits[k]} onChange={e=>limit({...limits,[k]:Number(e.target.value)})}>
            {options.map(n=><option key={n} value={n}>{n} min</option>)}
          </select></label>)}
      </div>
      <div className="xp-days">
        <label><input type="checkbox" checked={trip.tolls} onChange={e=>change({...trip,tolls:e.target.checked})}/>Avoid tolls</label>
        <span>Static roads · No traffic</span>
      </div>
      {problem?<p role="status" className="xp-error">{problem} <button className="xp-link" onClick={p.retry}>Retry</button></p>:
        !travel?<p role="status" className="xp-info">Tracing both drives to every office…</p>:<>
          <div className="xp-reach-count" role="status"><strong>{qty(results.output.all.length,'office')} within both limits</strong>
            <span>{qty(results.output.leads.length,'lead')} · {schedule.days} days per week</span></div>
          <div className="xp-chips" role="group" aria-label="Reachable offices">
            {(Object.keys(segments) as Segment[]).map(k=><button key={k} aria-pressed={category===k} onClick={()=>{pick(k);show(6)}}>
              {segments[k]} <b>{k==='jobs'&&jobNote?'—':results.output[k].length}</b></button>)}
          </div>
          {jobNote&&<p className="xp-caption">{jobNote}</p>}
          <p className="xp-road-key"><span>{category==='all'?'Reachable':'Selected'}</span><span>Ad</span><span>Equity</span>· Other dots stay visible</p>
          {view.length===0?<p className="xp-info">No confirmed matches here. Try All or adjust a limit.</p>:
            <div className="xp-reach-list">
              {view.slice(0,take).map(v=>{
                const {row}=v.dot
                const label=[v.job?'Checked ad':'',v.equity?'Equity':'',v.grad?'New grads':'',v.mentor?'Mentoring':'',v.saved?'Saved':''].filter(Boolean)
                return <button key={row.id} onClick={()=>select(v.dot)} aria-label={'Route to '+row.name}>
                  <strong>{row.name}</strong><ChevronRight size={14}/><span>{both(v.out,v.back)} · {duration((v.out+v.back)*schedule.days)}/wk</span>
                  <small>{label.length?label.join(' · '):row.office.address} · {row.zip}</small>
                </button>
              })}
              {view.length>take&&<button className="xp-link" onClick={()=>show(take+12)}>More offices · {view.length-take} left</button>}
            </div>}
          <p className="xp-caption">Leads include checked ads, equity, mentoring, graduate or saved offices. Legs round up. Weekly totals use seconds. Confirm parking, traffic and job status.</p>
          <p className="xp-caption">{results.unavailable} beyond {p.horizon} minutes in either direction or disconnected · {results.unsnapped} without a road nearby.
            {!!results.same&&' '+qty(results.same,'office')+' at the same road junction excluded. Check walking access.'}
            {road&&' Home is '+road.homeSnap+' m from the road anchor. OpenStreetMap · '+road.roadDate?.slice(0,10)+'.'}</p>
        </>}
    </>}
    <p className="xp-caption">Your home pin is used for routing in this tab. Reload to forget it.</p>
    <button className="xp-link" onClick={clear}>Clear pins & leave</button>
  </div>
}

export function CompareDrive({current,restore}:{current?:Scenario;restore:(s:Scenario)=>void}) {
  const {planner:p,index}=useFinder()
  const saved=p.reference
  if(!saved)return <button className="xp-alt xp-hold" disabled={!current}
    onClick={()=>p.hold(current)}><Scale size={15}/>Hold as trip A</button>
  const invalid=currentTrip(saved.plan,index).work
  const changed=invalid.missing||invalid.point.join()!==saved.plan.work.point.join()
  const ready=current&&current.plan===saved.plan&&current.schedule===saved.schedule
  return <div className="xp-compare-drive">
    <div><strong><Check size={14}/> Trip A held</strong>
      <button className="xp-icon" aria-label="Clear trip comparison" onClick={()=>p.hold(undefined)}><X size={15}/></button></div>
    {changed?<p className="xp-error">The original office moved or is unavailable. Hold a new trip to compare.</p>:<>
      <strong>{saved.plan.home.label} → {saved.plan.work.label}</strong>
      <p>{both(saved.route.morning.seconds,saved.route.evening.seconds)} · {saved.schedule.days} days · {saved.plan.tolls?'Avoid tolls':'Tolls allowed'}</p>
      {ready?<p>Pick a different office, move home or change your workweek to compare.</p>:
        current?<><div className="xp-time-table">
          <span/><span>Day</span><span>Week</span><span>Month</span>
          {[saved,current].map((v,i)=><div key={i}><strong>{i?'B':'A'}</strong>{totals(v.route,v.schedule.days).map((t,j)=><b key={j}>{t}</b>)}</div>)}
        </div><strong>{durationDelta(saved,current)}</strong></>:null}
      {!ready&&<button className="xp-link" onClick={()=>restore(saved)}>Restore trip A <ArrowUpRight size={13}/></button>}
    </>}
  </div>
}

export function TripOffice({trip}:{trip:Trip}) {
  const {index,open,investigate}=useFinder()
  const row=trip.work.office&&index.byId.get(trip.work.office)
  if(!row||trip.work.example||trip.work.missing)return null
  return <div className="xp-actions xp-trip-office">
    <button className="xp-link" onClick={()=>open(row.id)}>Office details<ArrowUpRight size={14}/></button>
    <button className="xp-link" onClick={()=>investigate(row.id,'study')}>Area guide<MapPin size={13}/></button>
  </div>
}
