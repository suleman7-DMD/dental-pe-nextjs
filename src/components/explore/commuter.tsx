'use client'

import {useEffect,useState} from 'react'
import {BriefcaseBusiness,CarFront,ChevronDown,ChevronUp,Expand,Home,LocateFixed,MapPin,RotateCw} from 'lucide-react'
import {travelTime,type CommuteResult} from '@/lib/maps/commute'
import {CompareDrive,Reachable,TripOffice,type ReachProps} from './reachable'
import type {Schedule} from '@/lib/explore/reach'
import {clock,roads,totals,type End,type Trip} from '@/lib/explore/drive'

export function useRoute(trip?:Trip) {
  const [last,publish]=useState<{trip:Trip;route?:CommuteResult;error?:string;attempt:number}>()
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    if(!trip)return
    const abort=new AbortController()
    const load=async()=>{
      try{
        const route=await roads(trip,abort.signal)
        if(!abort.signal.aborted)publish({trip,route,attempt})
      }catch(e){
        if(!abort.signal.aborted)publish({trip,attempt,error:e instanceof Error && !/fetch|abort|timed out/i.test(e.message)?e.message:'Road estimates unavailable. Try again.'})
      }
    }
    const t=setTimeout(load,160)
    return ()=>{clearTimeout(t);abort.abort()}
  },[trip,attempt])
  const current=last?.trip===trip && last?.attempt===attempt?last:undefined
  return {route:current?.route,error:current?.error,retry:()=>retry(n=>n+1)}
}
export function Commuter({trip,status,setting,place,fit,reset,change,restore,compact,toggle,schedule,update,reach,mode,...props}:ReachProps&{
  reach:boolean;mode:(v:boolean)=>void
  trip:Trip;status:ReturnType<typeof useRoute>;setting?:End;place:(end?:End)=>void
  fit:()=>void;reset:()=>void;change:(t:Trip)=>void;restore:(t:Trip)=>void;compact:boolean;toggle:()=>void
  schedule:Schedule;update:(s:Schedule)=>void
}) {
  const {route,error,retry}=status
  const {out,back,days}=schedule
  const result=route?totals(route,days):undefined
  const snap=route?Math.max(route.morning.snapMeters,route.evening.snapMeters):0
  const prompt=trip.home.example?trip.work.example?'Example trip. Drag home to where you’ll live, then choose an office.':
    'Example home. Drag it to where you’ll live or search for a ZIP.':trip.work.example?
    'Example workplace. Choose an office or drag the work pin.':'Drag either pin or choose another office.'
  return <section className="xp-guide xp-glass xp-commuter" data-compact={compact} aria-label="Drive planner">
    <div className="xp-head">
      <button className="xp-heading" aria-label="Drive planner" aria-expanded={!compact} onClick={toggle}>
        <span className="xp-kicker"><CarFront size={15}/>Drive time <span>· Static</span></span>{compact?<ChevronUp size={16}/>:<ChevronDown size={16}/>}
      </button>
      <button className="xp-link" onClick={fit}><Expand size={14}/>{reach?'Fit offices':'Fit pins'}</button>
    </div>
    {compact?<button className="xp-summary" onClick={toggle}>{reach?'Show reachable offices':result?<><b>{result[0]} / day</b><span>{result[1]} / week</span><span>{days} days</span></>:error||trip.work.missing?'Edit route':'Estimating…'}</button>:
      <>
      <div className="xp-tabs" role="group" aria-label="Drive analysis">
        <button aria-pressed={!reach} onClick={()=>mode(false)}>Trip</button>
        <button aria-pressed={reach} onClick={()=>mode(true)}>Reachable</button>
      </div>
      <div className="xp-guide-body" key={reach?'reach':'trip'}>
        {reach?<Reachable {...props} trip={trip} change={change} place={()=>place('home')}/>:<>
        <p className="xp-intro">{prompt}</p>
        <div role="status">{trip.work.missing?<p className="xp-error">This office is no longer mapped. Tap a new workplace.</p>:
          result?<div className="xp-totals">{result.map((s,i)=><span key={i}><strong>{s}</strong>{['Daily','Weekly','Monthly'][i]}</span>)}</div>:
          error?<p className="xp-error">{error} <button className="xp-link" onClick={retry}>Retry</button></p>:<p className="xp-info">Estimating on local roads…</p>}</div>
        <div className="xp-days">
          <label>Days / week<select aria-label="Days per week" value={days} onChange={e=>update({...schedule,days:Number(e.target.value)})}>
            {[1,2,3,4,5,6,7].map(n=><option key={n}>{n}</option>)}</select></label>
          <label><input type="checkbox" checked={trip.tolls} onChange={e=>change({...trip,tolls:e.target.checked})}/> Avoid tolls</label>
        </div>
        <div className="xp-stops">{(['home','work'] as const).map((end,i)=>{
          const leg=i?route?.evening:route?.morning
          const Icon=i?BriefcaseBusiness:Home
          const value=i?back:out
          return <div key={end}>
            <div className="xp-place">
              <Icon size={17}/>
              <button title={trip[end].label} aria-label={'Place '+end+' pin'} aria-pressed={setting===end} onClick={()=>place(setting===end?undefined:end)}>
                <span>{trip[end].label}</span><MapPin size={14}/></button>
            </div>
            <div className="xp-depart">
              <label>Leave {end}<input type="time" aria-label={'Leave '+end} value={value} onChange={e=>update({...schedule,[i?'back':'out']:e.target.value})}/></label>
              <span><strong>{leg?travelTime(leg.seconds):'—'}</strong><small>{leg?(leg.meters/1609.344).toFixed(1)+' mi · Arrive '+clock(value,leg.seconds):'No estimate yet'}</small></span>
            </div>
          </div>
        })}</div>
        <TripOffice trip={trip}/>
        <CompareDrive current={route?{plan:trip,route,schedule}:undefined} restore={({plan,schedule})=>{restore(plan);update(schedule)}}/>
        <p className="xp-caption">Static road times exclude traffic. Departure changes arrival only. Totals use unrounded times and 52 weeks ÷ 12. Pins last until reload.</p>
        {snap>=100 && <p className="xp-caption">The route starts or ends up to {Math.round(snap)} m from a pin.</p>}
        <div className="xp-actions">
          <button className="xp-link" onClick={reset}><RotateCw size={13}/>Reset example</button>
          <button className="xp-link" onClick={()=>place('home')}><LocateFixed size={13}/>Set home on map</button>
        </div>
        {!trip.home.example&&<button className="xp-link" onClick={props.clear}>Clear pins & leave</button>}
        </>}
      </div></>}
  </section>
}
