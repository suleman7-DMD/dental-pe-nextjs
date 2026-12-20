'use client'

import './explore.css'
import {useCallback,useEffect,useMemo,useState,type ReactNode} from 'react'
import {BriefcaseBusiness,Building2,CarFront,ChartNoAxesCombined,CircleDollarSign,Combine,UsersRound,X} from 'lucide-react'
import {useFinder} from '../opportunities/context'
import {useJobs} from '../jobs/feed'
import {center,circleShape} from '@/lib/opportunities/geography'
import type {Region} from '@/lib/opportunities/recommend'
import {currentAds,groups,inventory,lenses,reference,sharedSites,tour,type Lens,type Dot,type Point,type Traits} from '@/lib/explore/model'
import {destination,sampleTrip,type End,type Trip} from '@/lib/explore/drive'
import type {Skin} from '@/lib/explore/paint'
import {Atlas,type Jump} from './atlas'
import {Legend} from './key'
import {AreaGuide,OfficeGuide,Stops} from './guide'
import {Commuter,defaultSchedule,useRoute} from './commuter'

const icons={practice:Building2,team:UsersRound,fees:CircleDollarSign,hiring:BriefcaseBusiness,market:ChartNoAxesCombined,compare:Combine,drive:CarFront}
const mobile=()=>typeof window!=='undefined' && window.innerWidth<=800
const allLenses=Object.keys(lenses) as Lens[]
const initial:Skin={day:false,opacity:.6,shade:'none',lens:'practice',labels:true}
export interface ExploreTarget {id:string;key:number;zip?:string}
function visitArea(r:Region,ring:boolean):Jump {
  const b=r.market.bounds
  const p=center(r.zip)
  const points:Point[]=b?[[b[0],b[1]],[b[2],b[3]]]:p?[p]:r.offices.flatMap(row=>row.point?[row.point]:[])
  if(ring && p)points.push(...circleShape(r.zip).features[0].geometry.coordinates[0] as Point[])
  return {points,zoom:12}
}
const fitTrip=(trip:Trip):Jump=>({points:[trip.home.point,trip.work.point],drive:true})
function updateDestination(trip:Trip,dot:Dot) {
  return {...trip,work:destination(dot)}
}
export default function Explore({modes,target}:{modes:ReactNode;target:ExploreTarget}) {
  const {index,book,prefs}=useFinder()
  const jobs=useJobs()
  const [skin,setSkin]=useState(initial)
  const {lens,shade}=skin
  const [active,select]=useState('')
  const [traits,setTraits]=useState<Traits>(['fee_for_service','network'])
  const [pinned,lock]=useState(false)
  const [zip,follow]=useState('')
  const [baseline,compare]=useState('')
  const [jump,fly]=useState<Jump>({})
  const [ids,choose]=useState<string[]>([])
  const [selected,view]=useState('')
  const [compact,fold]=useState(mobile)
  const [keyClosed,foldKey]=useState(mobile)
  const [plan,planTrip]=useState<Trip>()
  const [schedule,update]=useState(defaultSchedule)
  const [placing,place]=useState<End>()
  const [sample,example]=useState(true)
  const [focus,handle]=useState(0)
  const trip=lens==='drive'?plan:undefined
  const status=useRoute(trip)
  const blocked=jobs.error || jobs.stale || !jobs.ready
  const jobNote=jobs.error?'Job check unavailable. Only directory mentions are shown.':jobs.stale?'The last check is stale. Current ads are hidden.':!jobs.ready?'Checking the latest ads…':''
  const ads=useMemo(()=>currentAds(jobs.pairs,jobs.now,blocked),[jobs.pairs,jobs.now,blocked])
  const bench=useMemo(()=>reference(index),[index])
  const data=useMemo(()=>inventory(index,groups(lens,index,ads,traits),active,lens,ads),[lens,index,active,ads,traits])
  const sites=useMemo(()=>sharedSites(data.dots),[data.dots])
  const highlights=useMemo(()=>tour(data,lens,shade,bench),[data,lens,shade,bench])
  const current=data.byZip.get(zip)||data.byZip.get(highlights[0]?.zip)||data.byZip.get(index.rows[0]?.zip)
  const stops=ids.flatMap(id=>data.byId.get(id)||[])
  const detail=data.byId.get(selected)
  const area=current?.region
  const change=useCallback((patch:Partial<Skin>)=>setSkin(s=>({...s,...patch})),[])
  const dismiss=useCallback(()=>{choose([]);view('')},[])
  const pickArea=useCallback((r:Region,zoom=true)=>{
    follow(r.zip);lock(true);dismiss()
    if(zoom)fly(visitArea(r,lens==='market'||shade==='reach'))
    if(mobile())foldKey(true)
  },[dismiss,lens,shade])
  function chooseGroup(value:string) {
    select(value)
    dismiss()
    if(mobile())foldKey(true)
    if(!pinned)follow('')
  }
  function reset() {
    lock(false);follow('');dismiss();fly({});place(undefined)
    if(mobile()){fold(true);foldKey(true)}
  }
  function start(t:Trip,isSample:boolean) {
    example(isSample);planTrip(t);place(undefined);fly(fitTrip(t));fold(false)
  }
  function exampleTrip(office?:Dot) {
    const home=[prefs.home,area?.zip,'',...index.regions.map(r=>r.zip)].find(k=>k && center(k))
    return home?sampleTrip(data.dots,home,prefs.avoidTolls,office):undefined
  }
  function chooseLens(next:Lens,office?:Dot) {
    const wasDrive=lens==='drive'
    setSkin(v=>({...v,lens:next,shade:lenses[next].shade}))
    select('');dismiss();place(undefined)
    foldKey(mobile() && next!=='compare')
    if(!pinned)follow('')
    if(next==='drive') {
      const nextTrip=plan?(office?updateDestination(plan,office):plan):exampleTrip(office)
      if(nextTrip)start(nextTrip,plan?sample:true)
    } else if(wasDrive) {
      fold(mobile());fly({})
    } else if(mobile())fold(true)
  }
  function selectDots(keys:string[]) {
    choose(keys)
    view(keys.length===1?keys[0]:'')
    if(mobile())foldKey(true)
  }
  function pick(at:string,keys:string[]) {
    if(trip) {
      const dot=data.byId.get(keys[0])
      if(dot && keys.length===1)start(updateDestination(trip,dot),false)
      else if(keys.length)selectDots(keys)
      return
    }
    if(at){follow(at);lock(true)}
    if(mobile())foldKey(true)
    selectDots(keys)
    if(!keys.length) fold(false)
  }
  function drop(end:End,point:Point,areaZip:string) {
    if(!trip)return
    const r=index.byZip.get(areaZip)
    const t={...trip,[end]:{point,label:r?r.name+' · '+areaZip:'Dropped pin'}}
    planTrip(t);place(undefined);example(false)
    if(placing){fold(false);fly(fitTrip(t))}
  }
  function arm(end?:End) {
    place(end)
    if(mobile())fold(!!end)
  }
  function go(r:Region) {
    pickArea(r)
    fold(false)
  }
  // Finder search and the office profile can move the map without rebuilding it.
  if(target.key!==focus) {
    handle(target.key)
    const r=index.byZip.get(target.zip||'')
    const dot=data.byId.get(target.id)
    if(r) {
      if(trip && center(r.zip))start({...trip,home:{point:center(r.zip)!,label:'ZIP '+r.zip+' center'}},false)
      else go(r)
    } else if(dot) {
      if(trip)start(updateDestination(trip,dot),false)
      else {
        follow(dot.row.zip);lock(true);selectDots([dot.row.id]);fly({points:[dot.point],zoom:14.6})
      }
    }
  }
  useEffect(()=>{
    function escape(e:KeyboardEvent) {
      if(e.key!=='Escape' || document.querySelector('dialog[open]'))return
      if(placing)place(undefined)
      else if(ids.length)dismiss()
      else if(pinned)lock(false)
      else if(!keyClosed)foldKey(true)
      else fold(true)
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[dismiss,ids.length,pinned,placing,keyClosed])
  const next=highlights[(highlights.findIndex(r=>r.zip===area?.zip)+1)%highlights.length]
  return <>
    <section className="of-toolbar xp-tools" aria-label="Explore controls">
      {modes}
      <div className="xp-lenses" role="group" aria-label="Map views">
        {allLenses.map(k=>{
          const Icon=icons[k],item=lenses[k]
          return <button key={k} aria-label={item.label} aria-pressed={lens===k} onClick={()=>chooseLens(k)}><Icon size={17}/>
            <span>{item.label}</span><b>{item.short}</b></button>
        })}
      </div>
    </section>
    <main className="xp" data-day={skin.day} data-lens={lens} data-legend={!keyClosed} data-small={compact}>
      <Atlas inventory={data} skin={skin} bench={bench} saved={book.ids} current={area?.zip||''} selected={selected}
        locked={pinned || !!stops.length} jump={jump} hover={follow} pick={pick} reset={reset} change={change}
        trip={trip} route={status.route} placing={placing} place={drop} compact={compact} sites={sites}/>
      {!trip && <Legend skin={skin} inventory={data} bench={bench} change={change} active={active} ads={ads}
        select={chooseGroup} traits={traits} pair={v=>{setTraits(v);select('');dismiss();if(!pinned)follow('')}}
        collapsed={keyClosed} toggle={()=>{foldKey(!keyClosed);if(mobile() && keyClosed){dismiss();fold(true)}}} jobNote={jobNote}/>}
      {stops.length?<OfficeGuide dots={stops} chosen={detail} choose={view} back={dismiss} ads={ads} traits={traits} lens={lens}
          site={sites.get(selected)} showSite={dots=>{selectDots(dots.map(d=>d.row.id));view(selected);fly({points:dots.map(d=>d.point),zoom:13})}}
          drive={d=>chooseLens('drive',d)} zoom={d=>fly({points:[d.point],zoom:15})}/>:
        trip?<Commuter trip={trip} status={status} setting={placing} sample={sample} place={arm} schedule={schedule} update={update}
          reset={()=>{const t=exampleTrip();if(t)start(t,true)}} fit={()=>fly(fitTrip(trip))}
          change={planTrip} compact={compact} toggle={()=>fold(!compact)}/>:
          current && area && <AreaGuide inventory={data} local={current} bench={bench} lens={lens} locked={pinned}
            lock={v=>{follow(area.zip);lock(v)}} compact={compact} toggle={()=>{fold(!compact);if(mobile())foldKey(true)}}
            other={index.byZip.get(baseline)} compare={v=>{compare(v);lock(false);follow(area.zip)}} zoom={()=>pickArea(area)}
            offices={()=>selectDots(data.dots.filter(p=>p.row.zip===area.zip).reverse().map(d=>d.row.id))}
            next={next?()=>go(next):undefined} jobNote={jobNote}/>}
      {!trip && !stops.length && <Stops stops={highlights} go={go} current={area?.zip||''} locked={pinned}/>}
      {trip && !stops.length && <div className="xp-discover xp-route-help xp-glass">
        {placing?<><b>Tap to place {placing}</b><button className="xp-link" onClick={()=>arm(undefined)}>Cancel<X size={14}/></button></>:
          <><i/>Drag pins or tap an office to set work</>}
      </div>}
      <h1 className="xp-sr">Explore Chicagoland dental offices</h1>
    </main>
  </>
}
