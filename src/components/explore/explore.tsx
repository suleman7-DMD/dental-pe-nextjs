'use client'

import {useCallback,useEffect,useMemo,useState} from 'react'
import {BriefcaseBusiness,Building2,CarFront,ChartNoAxesCombined,CircleDollarSign,Clock,Combine,Compass,KeyRound,Layers,LayoutGrid,SlidersHorizontal,UsersRound,X} from 'lucide-react'
import {useFinder} from '../opportunities/context'
import {useJobs} from '../jobs/feed'
import {center,circleShape} from '@/lib/opportunities/geography'
import type {Region} from '@/lib/opportunities/recommend'
import {currentAds,groups,inventory,lenses,reference,sharedSites,tour,type Lens,type Dot,type Point,type Traits} from '@/lib/explore/model'
import {featured,overview,signals,stories,type Kind} from '@/lib/explore/insights'
import {emptyFilters,filterCount,filterFor,type Filters} from '@/lib/explore/filters'
import {currentTrip,destination,sampleTrip,type End,type Trip} from '@/lib/explore/drive'
import type {Skin} from '@/lib/explore/paint'
import {Atlas,type Jump} from './atlas'
import {FilterPanel,Legend,MiniLegend} from './key'
import {AreaGuide,OfficeGuide,type GuideTab} from './guide'
import {Brief,Discover,GuidePrompt} from './brief'
import {Commuter,defaultSchedule,useRoute} from './commuter'

const icons={overview:Compass,practice:Building2,team:UsersRound,fees:CircleDollarSign,access:Clock,hiring:BriefcaseBusiness,ownership:KeyRound,market:ChartNoAxesCombined,compare:Combine,drive:CarFront}
const mobile=()=>typeof window!=='undefined' && window.innerWidth<=800
const dock:Lens[]=['overview','practice','hiring','ownership','market','team','fees','access','compare']
const initial:Skin={day:true,opacity:.74,shade:'flow',lens:'overview',labels:true,boundaries:false,callouts:true,bubbles:'none'}
export interface ExploreTarget {id:string;key:number;zip?:string}
type Panel='layers'|'filters'|'discover'|''
function visitArea(r:Region,ring:boolean):Jump {
  const b=r.market.bounds,p=center(r.zip)
  const points:Point[]=b?[[b[0],b[1]],[b[2],b[3]]]:p?[p]:r.offices.flatMap(row=>row.point?[row.point]:[])
  if(ring && p && r.radius?.ratio)points.push(...circleShape(r.zip).features[0].geometry.coordinates[0] as Point[])
  return {points,zoom:12}
}
function visitPair(a:Region,b:Region):Jump {
  return {points:[a,b].flatMap(r=>visitArea(r,false).points||[]),zoom:12}
}
const fitTrip=(trip:Trip):Jump=>({points:[trip.home.point,trip.work.point],drive:true})
const updateDestination=(trip:Trip,dot:Dot)=>({...trip,work:destination(dot)})
const themeKey='chi-atlas-appearance-v1'
function initialSkin() {
  try{return {...initial,day:localStorage.getItem(themeKey)!=='night'}}catch{return initial}
}
export default function Explore({target}:{target:ExploreTarget}) {
  const {index,book,prefs}=useFinder()
  const jobs=useJobs()
  const [skin,setSkin]=useState(initialSkin)
  const {lens,shade}=skin
  const [active,select]=useState('')
  const [traits,setTraits]=useState<Traits>(['fee_for_service','network'])
  const [filter,setFilter]=useState<Filters>(emptyFilters)
  const [panel,display]=useState<Panel>('')
  const [more,expand]=useState(false)
  const [kind,setKind]=useState<Kind>('space')
  const [pinned,lock]=useState(false)
  const [tab,setTab]=useState<GuideTab>('market')
  const [zip,follow]=useState('')
  const [baseline,compare]=useState('')
  const [jump,fly]=useState<Jump>({})
  const [ids,choose]=useState<string[]>([])
  const [fromFilters,setFromFilters]=useState(false)
  const [selected,view]=useState('')
  const [compact,fold]=useState(false)
  const [clean,clearScreen]=useState(false)
  const [plan,planTrip]=useState<Trip>()
  const [schedule,update]=useState(defaultSchedule)
  const [placing,place]=useState<End>()
  const [previous,remember]=useState<{skin:Skin;zip:string;ids:string[];selected:string;active:string;jump:Jump;tab:GuideTab;other:string;fromFilters:boolean}>()
  const [focus,handle]=useState(0)
  const itinerary=useMemo(()=>plan?currentTrip(plan,index):undefined,[plan,index])
  const trip=lens==='drive'?itinerary:undefined
  const status=useRoute(trip?.work.missing?undefined:trip)
  const jobNote=jobs.error?'Job check unavailable. Only directory mentions are shown.':jobs.stale?'The last check is stale. Current ads are hidden.':
    jobs.receipt?.health.problem?'Job check incomplete. Current ads are hidden.':!jobs.ready?'Checking the latest ads…':''
  const blocked=!!jobNote
  const ads=useMemo(()=>currentAds(jobs.pairs,jobs.now,blocked),[jobs.pairs,jobs.now,blocked])
  const adIds=useMemo(()=>new Set(ads.keys()),[ads])
  const bench=useMemo(()=>reference(index),[index])
  const totals=useMemo(()=>overview(index,ads),[index,ads])
  const predicate=useMemo(()=>trip?undefined:filterFor(filter,ads,book.ids,bench),[filter,ads,book.ids,bench,trip])
  const data=useMemo(()=>inventory(index,groups(lens,index,ads,traits),active,lens,ads,predicate),[lens,index,active,ads,traits,predicate])
  const sites=useMemo(()=>sharedSites(data.dots),[data.dots])
  const stats=useMemo(()=>signals(data,ads,bench),[data,ads,bench])
  const insights=useMemo(()=>stories(data,stats,bench,lens),[data,stats,bench,lens])
  const highlights=useMemo(()=>featured(insights,lens),[insights,lens])
  const targets=useMemo(()=>highlights.length?highlights.map(t=>t.area):tour(data,lens,shade,bench),[highlights,data,lens,shade,bench])
  const current=stats.get(zip)
  const stops=ids.flatMap(id=>data.byId.get(id)||[])
  const detail=data.byId.get(selected)
  const area=current?.local.region
  const filterN=filterCount(filter)+Number(!!data.chosen)
  const change=useCallback((patch:Partial<Skin>)=>{
    if(patch.day!=null)try{localStorage.setItem(themeKey,patch.day?'day':'night')}catch{}
    setSkin(s=>({...s,...patch}))
  },[])
  const dismiss=useCallback(()=>{choose([]);view('');setFromFilters(false)},[])
  const closeArea=useCallback(()=>{lock(false);follow('');fold(false);compare('');dismiss();setTab('market')},[dismiss])
  const go=useCallback((r:Region)=>{
    expand(false);display('');follow(r.zip);lock(true);dismiss();fold(false);setTab('market')
    const anchor=index.byZip.get(baseline)
    fly(anchor?visitPair(anchor,r):visitArea(r,['flow','reach','balance'].includes(shade)))
  },[dismiss,shade,baseline,index.byZip])
  function inspect(k:GuideTab) {
    if(!area)return
    lock(true);setTab(k)
    if(k==='nearby' && area.radius?.ratio)fly(visitArea(area,true))
  }
  function chooseGroup(value:string) {
    select(value);dismiss()
    if(!pinned)follow('')
  }
  function reset() {
    closeArea();expand(false);display('');fly({});place(undefined)
  }
  function clear() {
    select('');setFilter(emptyFilters);dismiss()
  }
  function start(t:Trip) {
    planTrip(t);place(undefined);fly(fitTrip(t));fold(false)
    display('');dismiss()
  }
  function exampleTrip(office?:Dot) {
    const home=[prefs.home,area?.zip,targets[0]?.zip,...index.regions.map(r=>r.zip)].find(k=>k && center(k))
    return home?sampleTrip(data.dots,home,prefs.avoidTolls,office):undefined
  }
  function chooseLens(next:Lens,office?:Dot) {
    expand(false)
    const wasDrive=lens==='drive'
    if(next==='drive') {
      const nextTrip=itinerary?(office?updateDestination(itinerary,office):itinerary):exampleTrip(office)
      if(!nextTrip)return
      if(!wasDrive)remember({skin,zip:pinned?zip:'',selected,ids,active,jump,tab,other:baseline,fromFilters})
      start(nextTrip)
      lock(false);follow('');compare('')
    } else {
      if(wasDrive) {fold(false);fly({})}
      display(next==='overview'||next==='hiring'||next==='ownership'?'':'layers')
      if(!pinned)follow('')
      if(next==='overview' && lens===next) {clear();reset()}
    }
    setSkin(v=>({...v,lens:next,shade:lenses[next].shade,bubbles:'none'}))
    select('');dismiss();place(undefined)
  }
  function exitDrive() {
    if(!previous){chooseLens('overview');return}
    const {skin:prior,active,ids,selected,zip,jump,tab,other}=previous
    setSkin({...prior,day:skin.day});select(active)
    setFromFilters(previous.fromFilters)
    choose(ids);view(selected);follow(zip);lock(!!zip);compare(other);setTab(tab)
    display('');fold(false);place(undefined);expand(false);fly({...jump,restore:true})
  }
  function selectDots(keys:string[]) {
    setFromFilters(panel==='filters')
    choose(keys);view(keys.length===1?keys[0]:'')
    display('');fold(false)
  }
  function pick(at:string,keys:string[]) {
    clearScreen(false);expand(false)
    if(trip) {
      const dot=data.byId.get(keys[0])
      if(dot && keys.length===1)start(updateDestination(trip,dot))
      else if(keys.length)selectDots(keys)
      return
    }
    if(!at && !keys.length) {closeArea();display('');return}
    const compared=baseline&&index.byZip.get(at)
    if(compared){go(compared);return}
    if(at) {
      follow(at);lock(true);setTab('market')
      const r=index.byZip.get(at)
      if(mobile() && r && !keys.length)fly(visitArea(r,true))
    }
    selectDots(keys)
  }
  function drop(end:End,point:Point,areaZip:string) {
    if(!trip)return
    const r=index.byZip.get(areaZip)
    const t={...trip,[end]:{point,label:r?r.name+' · '+areaZip:'Dropped pin'}}
    planTrip(t);place(undefined)
    if(placing){fold(false);fly(fitTrip(t))}
  }
  function arm(end?:End) {
    place(end)
    if(mobile())fold(!!end)
  }
  function toggle(next:Panel) {
    dismiss();expand(false);fold(false)
    if(!pinned)follow('')
    display(panel===next?'':next)
  }
  function discover(chosen?:Kind) {
    setKind(chosen??(predicate||active?'mix':lens==='hiring'?'work':lens==='ownership'?'buy':lens==='overview'||lens==='market'?'space':'mix'))
    toggle('discover')
  }
  // Deep links and the shared search can move the camera without replacing
  // the mounted map. A refresh cannot repeat the last external command.
  if(target.key!==focus) {
    handle(target.key);clearScreen(false)
    const r=index.byZip.get(target.zip||'')
    const dot=data.byId.get(target.id)
    if(r) {
      if(trip && center(r.zip))start({...trip,home:{point:center(r.zip)!,label:'ZIP '+r.zip+' center'}})
      else go(r)
    } else if(dot) {
      if(trip)start(updateDestination(trip,dot))
      else if(baseline && index.byZip.has(dot.row.zip))go(index.byZip.get(dot.row.zip)!)
      else {
        follow(dot.row.zip);lock(true);setTab('market');selectDots([dot.row.id]);fly({points:[dot.point],zoom:14.6})
      }
    }
  }
  // An explicitly pinned ZIP can be bookmarked or reloaded. Keep pointer
  // previews and private commute pins out of the address bar.
  const bookmark=!trip && (baseline || (pinned && area?.zip)) || ''
  useEffect(()=>{
    const url=new URL(location.href)
    if(url.searchParams.has('office') || url.searchParams.has('sheet') ||
      (url.searchParams.get('guide')||'')===bookmark)return
    if(bookmark)url.searchParams.set('guide',bookmark)
    else url.searchParams.delete('guide')
    history.replaceState({finderLayer:history.state?.finderLayer},'',url)
  },[bookmark])
  useEffect(()=>{
    function escape(e:KeyboardEvent) {
      if(e.key!=='Escape' || document.querySelector('dialog[open]'))return
      if(more)expand(false)
      else if(clean)clearScreen(false)
      else if(placing)place(undefined)
      else if(panel)display('')
      else if(ids.length)dismiss()
      else if(baseline)compare('')
      else if(trip)fold(v=>!v)
      else closeArea()
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[dismiss,ids.length,placing,clean,panel,closeArea,baseline,trip,more])
  const next=targets[(targets.findIndex(r=>r.zip===area?.zip)+1)%targets.length]
  const chosenArea=area && current && !stops.length && !trip && !panel
  const hideBrief=!!trip || !!panel || !!stops.length || !!chosenArea
  const list=(dots:Dot[])=>selectDots([...dots].sort((a,b)=>
    Number(b.highlight)-Number(a.highlight)||Number(ads.has(b.row.id))-Number(ads.has(a.row.id))||
    Number(b.bin.id==='equity')-Number(a.bin.id==='equity')||a.row.name.localeCompare(b.row.name)).map(d=>d.row.id))
  return <main className="xp" data-day={skin.day} data-lens={lens} data-panel={panel} data-clean={clean} data-area={!!chosenArea} data-busy={hideBrief}>
    <Atlas inventory={data} skin={skin} bench={bench} saved={book.ids} current={clean?'':area?.zip||''} selected={selected}
      locked={pinned&&!!area||!!stops.length||!!panel||more} jump={jump} hover={follow} pick={pick} reset={reset} change={change}
      radius={pinned&&tab==='nearby'&&!baseline} panel={!!panel&&!pinned}
      trip={trip} route={status.route} placing={placing} place={drop} compact={compact} sites={sites}
      stories={highlights} visit={go} ads={adIds} compare={baseline} clean={clean} toggleClean={()=>clearScreen(!clean)}
      brief={visible=><Brief totals={totals} inventory={data} lens={lens} jobNote={jobNote} discover={discover} choose={chooseLens}
        clear={clear} filtering={!!filterN} ads={ads} visible={visible} list={list}
        shift={bounds=>{reset();if(bounds)fly({points:bounds,overview:true,zoom:11.6})}}/>}/>
    {!clean&&<>
      {!trip&&<>
        <div className="xp-tools">
          <button className="xp-glass" aria-label="Map key and layers" aria-expanded={panel==='layers'} onClick={()=>toggle('layers')}><Layers/><span>Layers</span></button>
          <button className="xp-glass" aria-label="Filters" aria-expanded={panel==='filters'} onClick={()=>toggle('filters')}><SlidersHorizontal/><span>Filters</span>{filterN>0&&<b>{filterN}</b>}</button>
          <button className="xp-glass" aria-label="Drive time" onClick={()=>chooseLens('drive')}><CarFront/><span>Drive time</span></button>
        </div>
        <MiniLegend skin={skin} inventory={data} bench={bench} open={()=>toggle('layers')} current={area?.zip}/>
      </>}
      <nav className="xp-lenses xp-glass" aria-label="Map views" data-expanded={more}>
        {dock.map(k=>{
          const Icon=icons[k],item=lenses[k]
          return <button key={k} data-lens={k} aria-label={item.label} title={item.label} aria-pressed={lens===k} onClick={()=>chooseLens(k)}><Icon size={19}/>
            <span>{item.label}</span><b>{k==='market'?'Market':item.short}</b></button>
        })}
        <button className="xp-more" aria-expanded={more} aria-label="More views" aria-pressed={dock.indexOf(lens)>=4} onClick={()=>expand(!more)}>
          {more?<X size={19}/>:<LayoutGrid size={19}/>}<b>{more?'Close':dock.indexOf(lens)>=4?lenses[lens].short:'More'}</b>
        </button>
      </nav>
      {panel==='layers'?<Legend skin={skin} inventory={data} bench={bench} change={change} active={active} ads={ads}
        select={chooseGroup} traits={traits} pair={v=>{setTraits(v);select('');dismiss();if(!pinned)follow('')}}
        toggle={()=>display('')} jobNote={jobNote}/>:
      panel==='filters'?<FilterPanel value={filter} set={setFilter} reset={clear} clearGroup={()=>chooseGroup('')} close={()=>display('')} inventory={data} jobNote={jobNote}
        list={()=>list(data.dots.filter(d=>!filterN&&!active||d.highlight))}/>:
      panel==='discover'?<Discover all={insights} initial={kind} visit={go} jobNote={jobNote} close={()=>display('')}/>:
      stops.length?<OfficeGuide dots={stops} chosen={detail} choose={id=>{
          view(id)
          if(id && !pinned && !trip) {follow(data.byId.get(id)?.row.zip||'');lock(true);setTab('market')}
        }} back={dismiss} returnTo={fromFilters?()=>toggle('filters'):undefined} ads={ads} traits={traits} lens={lens}
          site={sites.get(selected)} showSite={dots=>{selectDots(dots.map(d=>d.row.id));view(selected);fly({points:dots.map(d=>d.point),zoom:13})}}
          drive={d=>chooseLens('drive',d)} zoom={d=>fly({points:[d.point],zoom:15})}/>:
        trip?<Commuter trip={trip} status={status} setting={placing} place={arm} schedule={schedule} update={update}
          reset={()=>{const t=exampleTrip();if(t)start(t)}} fit={()=>fly(fitTrip(trip))}
          change={planTrip} compact={compact} toggle={()=>fold(!compact)}/>:
          current && area?<AreaGuide inventory={data} signal={current} bench={bench} lens={lens} locked={pinned}
            lock={v=>{follow(area.zip);lock(v);if(!v){fold(false);setTab('market')}}} compact={compact} toggle={()=>{fold(!compact);lock(true)}}
            other={index.byZip.get(baseline)} compare={v=>{compare(v);lock(!v);follow(area.zip);setTab('market')}} chooseArea={go}
            zoom={()=>{lock(true);fly(visitArea(area,tab==='nearby'||['flow','reach','balance'].includes(shade)))}}
            tab={tab} setTab={inspect} ads={ads} list={list}
            offices={key=>list(data.dots.filter(p=>p.row.zip===area.zip&&(!key||p.bin.id===key)))}
            next={next?()=>go(next):undefined} jobNote={jobNote} shade={skin.shade} shadeBy={shade=>change({shade})} close={closeArea}/>:
          <GuidePrompt open={()=>{if(next)go(next);else discover()}} preview={highlights[0]}/>}
      {trip && !stops.length && <div className="xp-route-help xp-glass">
        {placing?<><b>Tap to place {placing}</b><button className="xp-link" onClick={()=>arm(undefined)}>Cancel<X size={14}/></button></>:
          <><CarFront size={16}/>Drag pins or tap an office<button className="xp-icon" aria-label="Exit drive planner" onClick={exitDrive}><X size={16}/></button></>}
      </div>}
    </>}
  </main>
}
