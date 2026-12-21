'use client'

import {useCallback,useEffect,useEffectEvent,useMemo,useRef,useState} from 'react'
import {BriefcaseBusiness,Building2,CarFront,ChartNoAxesCombined,CircleDollarSign,Clock,Combine,Compass,KeyRound,Layers,LayoutGrid,SlidersHorizontal,UsersRound,X} from 'lucide-react'
import {useQueryClient} from '@tanstack/react-query'
import {useFinder} from '../opportunities/context'
import {useJobs} from '../jobs/feed'
import {center,circleShape} from '@/lib/opportunities/geography'
import type {Region} from '@/lib/opportunities/recommend'
import {currentAds,groups,inventory,lenses,reference,sharedSites,tour,type Lens,type Dot,type Point,type Traits} from '@/lib/explore/model'
import {featured,overview,signals,stories,type Kind} from '@/lib/explore/insights'
import {emptyFilters,filterCount,filterFor,type Filters} from '@/lib/explore/filters'
import {currentTrip,destination,sampleTrip,type End,type Trip} from '@/lib/explore/drive'
import type {Skin} from '@/lib/explore/paint'
import type {PocketLayer} from '@/lib/explore/layers'
import {Research,BriefButton,useReview} from './research'
import {MarketTours,TourStep} from './tours'
import {geographicTours,hiringAreas,officeTours,targets as stopOffices,themes,type Theme,type Stop} from '@/lib/explore/discovery'
import {groupAddresses,type AddressGroup} from '@/lib/explore/local-labels'
import {neighborhoods} from '@/lib/explore/pockets'
import type {Watch} from '@/lib/explore/notebook'
import {officeSite,sameSite,type Site} from '@/lib/explore/study'
import {circlePoints,defaultRange,validPoint,type Range} from '@/lib/explore/footprint'
import {SiteGuide} from './site-guide'
import {useStudy} from './use-study'
import {Atlas,pointZip,type Jump} from './atlas'
import {FilterPanel,Legend,MiniLegend} from './key'
import {AreaGuide,OfficeGuide,type GuideTab} from './guide'
import {Brief,Discover,GuidePrompt} from './brief'
import {reachable} from '@/lib/explore/reach'
import {Commuter,useRoute} from './commuter'

const icons={overview:Compass,practice:Building2,team:UsersRound,fees:CircleDollarSign,access:Clock,hiring:BriefcaseBusiness,ownership:KeyRound,market:ChartNoAxesCombined,compare:Combine,drive:CarFront}
const mobile=()=>typeof window!=='undefined' && window.innerWidth<=800
const dock:Lens[]=['overview','practice','hiring','ownership','market','team','fees','access','compare']
const initial:Skin={day:true,opacity:.74,shade:'flow',lens:'overview',labels:true,boundaries:false,callouts:true,bubbles:'none'}
export interface ExploreTarget {id:string;key:number;zip?:string;job?:string;pin?:Site;end?:End;watch?:Watch;action?:'drive'|'study'|'reach'}
type Panel='brief'|'layers'|'filters'|'discover'|'tours'|''
function visitArea(r:Region,ring:boolean):Jump {
  const b=r.market.bounds,p=center(r.zip)
  const points:Point[]=b?[[b[0],b[1]],[b[2],b[3]]]:p?[p]:r.offices.flatMap(row=>row.point?[row.point]:[])
  if(ring && p && r.radius?.ratio)points.push(...circleShape(r.zip).features[0].geometry.coordinates[0] as Point[])
  return {points,zoom:12}
}
function visitPair(a:Region,b:Region):Jump {
  return {points:[a,b].flatMap(r=>visitArea(r,false).points||[]),zoom:12}
}
function visitSite(s:Site,r:Range,a?:Site):Jump {
  const miles=r.unit==='mi'?r.value:Math.max(2,r.value*.42)
  return {points:[...circlePoints(s.point,miles,8),...(a?circlePoints(a.point,miles,8):[])],zoom:15}
}
const fitTrip=(trip:Trip):Jump=>({points:[trip.home.point,trip.work.point],drive:true})
const updateDestination=(trip:Trip,dot:Dot)=>({...trip,work:destination(dot)})
const themeKey='chi-atlas-appearance-v1'
function initialSkin() {
  try{return {...initial,day:localStorage.getItem(themeKey)!=='night'}}catch{return initial}
}
export default function Explore({target}:{target:ExploreTarget}) {
  const {index,book,prefs,notebook,board,planner}=useFinder()
  const jobs=useJobs()
  const client=useQueryClient()
  const [skin,setSkin]=useState(initialSkin)
  const [manualLayer,setManualLayer]=useState(false)
  const {lens,shade}=skin
  const [glass,setGlass]=useState<PocketLayer>()
  const [active,select]=useState('')
  const [traits,setTraits]=useState<Traits>(['fee_for_service','network'])
  const [filter,setFilter]=useState<Filters>(emptyFilters)
  const [panel,display]=useState<Panel>('')
  const [more,expand]=useState(false)
  const [kind,setKind]=useState<Kind>('space')
  const [topic,setTopic]=useState<Theme>('affluent')
  const [tourId,setTour]=useState('')
  const [pinned,lock]=useState(false)
  const [tab,setTab]=useState<GuideTab>('market')
  const [zip,follow]=useState('')
  const [baseline,compare]=useState('')
  const [jump,fly]=useState<Jump>({})
  const [ids,choose]=useState<string[]>([])
  const [street,relate]=useState<Pick<AddressGroup,'type'|'at'>>()
  const [source,origin]=useState<''|'current'|'reference'|'brief'>('')
  const [fromFilters,setFromFilters]=useState(false)
  const [selected,view]=useState('')
  const [compact,fold]=useState(false)
  const [clean,clearScreen]=useState(false)
  const {plan,planTrip,schedule,update,travel,category}=planner
  const [reach,screen]=useState(false)
  const [placing,place]=useState<End>()
  const [previous,remember]=useState<{skin:Skin;zip:string;ids:string[];selected:string;active:string;jump:Jump;tab:GuideTab;other:string;fromFilters:boolean}>()
  const [focus,handle]=useState(0)
  const itinerary=useMemo(()=>plan?currentTrip(plan,index):undefined,[plan,index])
  const trip=lens==='drive'?itinerary:undefined
  const screening=!!trip&&reach
  const status=useRoute(screening||trip?.work.missing?undefined:trip)
  const jobNote=jobs.error?'Job check unavailable. Only directory mentions are shown.':jobs.stale?'The last check is stale. Current ads are hidden.':
    jobs.receipt?.health.problem?'Job check incomplete. Current ads are hidden.':!jobs.ready?'Checking the latest ads…':''
  const review=useReview(jobNote)
  const [historyMap,viewHistory]=useState(false)
  const showHistory=historyMap&&panel==='brief'
  const blocked=!!jobNote
  const ads=useMemo(()=>currentAds(jobs.pairs,jobs.now,blocked),[jobs.pairs,jobs.now,blocked])
  const adIds=useMemo(()=>new Set(ads.keys()),[ads])
  const bench=useMemo(()=>reference(index),[index])
  const totals=useMemo(()=>overview(index,ads),[index,ads])
  const predicate=useMemo(()=>trip?undefined:filterFor(filter,ads,book.ids,bench),[filter,ads,book.ids,bench,trip])
  const data=useMemo(()=>inventory(index,groups(lens,index,ads,traits),active,lens,ads,predicate),[lens,index,active,ads,traits,predicate])
  const results=useMemo(()=>reachable(screening?travel?.times:undefined,planner.limits,data.dots,ads,book.ids),
    [screening,travel,planner.limits,data.dots,ads,book.ids])
  const within=results.output[category]
  const [reachFrame,recenter]=useState(0)
  const reachView=useMemo(()=>screening&&trip?{
    drive:true,zoom:11.4,reachFrame,points:[trip.home.point,...(within.length?within:results.output.all).map(s=>s.dot.point)]
  }:undefined,[screening,trip,within,results.output.all,reachFrame])
  const study=useStudy(index,data,!trip&&!clean)
  const {site,anchor,range,setSite,setAnchor,setRange,drag}=study
  const pockets=useMemo(()=>study.geo&&neighborhoods(study.geo,index),[study.geo,index])
  const geographic=useMemo(()=>pockets?geographicTours(pockets,index,bench):{},[pockets,index,bench])
  const hiring=useMemo(()=>pockets?hiringAreas(pockets,index,ads):[],[pockets,index,ads])
  const tours=useMemo(()=>officeTours(data,ads,{...geographic,hiring},travel),[data,ads,geographic,hiring,travel])
  const routeStops=tours[topic]
  const activeStop=routeStops.find(t=>t.id===tourId)
  const addresses=useMemo(()=>groupAddresses(data.dots),[data.dots])
  const related=street&&(street.type==='street'?addresses.along:addresses.together).get(street.at.row.id)
  const sites=useMemo(()=>sharedSites(data.dots),[data.dots])
  const stats=useMemo(()=>signals(data,ads,bench),[data,ads,bench])
  const insights=useMemo(()=>stories(data,stats,bench,lens),[data,stats,bench,lens])
  const highlights=useMemo(()=>featured(insights,lens),[insights,lens])
  const targets=useMemo(()=>highlights.length?highlights.map(t=>t.area):tour(data,lens,shade,bench),[highlights,data,lens,shade,bench])
  const current=stats.get(zip)
  const stops=related?.dots??ids.flatMap(id=>data.byId.get(id)||[])
  const detail=data.byId.get(selected)
  const area=current?.local.region
  const filterN=filterCount(filter)+Number(!!data.chosen)
  const change=useCallback((patch:Partial<Skin>)=>{
    if(patch.day!=null)try{localStorage.setItem(themeKey,patch.day?'day':'night')}catch{}
    if(patch.shade!=null||patch.bubbles!=null)setManualLayer(true)
    setSkin(s=>({...s,...patch}))
  },[])
  const dismiss=useCallback(()=>{origin('');relate(undefined);choose([]);view('');setFromFilters(false)},[])
  const clearStudy=useCallback(()=>{
    setTour('');setSite(undefined);setAnchor(undefined);drag(false);setRange(r=>r.unit==='min'?defaultRange:r)
  },[setSite,setAnchor,drag,setRange])
  const closeArea=useCallback(()=>{clearStudy();lock(false);follow('');fold(false);compare('');dismiss();setTab('market')},[dismiss,clearStudy])
  function examine(s:Site,r:Range=range,fit=true) {
    setTour('');clearScreen(false);setGlass(undefined);display('');expand(false);fold(false);dismiss();compare('')
    lock(true);follow(s.zip);setSite(s);setRange(r);drag(false)
    if(fit)fly(visitSite(s,r,anchor))
  }
  function moveSite(s:Site,moving:boolean) {
    setTour('');follow(s.zip);setSite(s);drag(moving);lock(true)
  }
  function preview(at:string,pt?:Point,id?:string) {
    if(pinned || trip || panel || ids.length || clean)return
    follow(at)
    if(!at||baseline||!pt||!validPoint(pt)){setSite(undefined);return}
    const dot=id&&data.byId.get(id)
    setSite(dot?officeSite(dot):{point:pt,zip:at})
  }
  const go=useCallback((r:Region)=>{
    expand(false);display('');follow(r.zip);lock(true);dismiss();fold(false);setTab('market')
    const point=center(r.zip)
    setTour('')
    if(anchor&&point){
      const s={zip:r.zip,point,label:r.zip+' ZIP center'}
      setSite(s);fly(visitSite(s,range,anchor));return
    }
    clearStudy()
    const referenceZip=index.byZip.get(baseline)
    fly(referenceZip?visitPair(referenceZip,r):visitArea(r,['flow','reach','balance'].includes(shade)))
  },[dismiss,shade,baseline,index.byZip,clearStudy,anchor,range,setSite])
  function inspect(k:GuideTab) {
    if(!area)return
    lock(true);setTab(k)
    if(k==='nearby' && area.radius?.ratio)fly(visitArea(area,true))
  }
  function chooseGroup(value:string) {
    select(value);dismiss()
    if(!pinned){follow('');clearStudy()}
  }
  function reset() {
    closeArea();setGlass(undefined);expand(false);display('');fly({});place(undefined)
  }
  function clear() {
    select('');setFilter(emptyFilters);dismiss()
  }
  function start(t:Trip) {
    planTrip(t);place(undefined);fly(fitTrip(t));fold(false);screen(false)
    display('');dismiss()
  }
  function exampleTrip(office?:Dot) {
    const home=[prefs.home,area?.zip,targets[0]?.zip,...index.regions.map(r=>r.zip)].find(k=>k && center(k))
    const t=home?sampleTrip(data.dots,home,prefs.avoidTolls,office):undefined
    return t&&prefs.home===home?{...t,home:{...t.home,example:false}}:t
  }
  function homeHere() {
    if(!site)return
    const base=itinerary??exampleTrip()
    if(!base)return
    remember({skin,zip,selected,ids,active,jump,tab,other:baseline,fromFilters})
    start({...base,home:{point:site.point,label:(area?.name||'Dropped pin')+' · Home'}})
    screen(true);planner.screen(true)
    lock(false);follow('');compare('');select('');expand(false)
    setSkin(v=>({...v,lens:'drive',shade:'none',bubbles:'none'}))
  }
  function reachMode(v:boolean) {
    screen(v);fold(false);place(undefined)
    if(v)planner.screen(true)
    else if(trip)fly(fitTrip(trip))
  }
  function chooseLens(next:Lens,office?:Dot) {
    expand(false);setGlass(undefined)
    const wasDrive=lens==='drive'
    if(next==='drive') {
      const nextTrip=itinerary?(office?updateDestination(itinerary,office):itinerary):exampleTrip(office)
      if(!nextTrip)return
      if(!wasDrive)remember({skin,zip:pinned?zip:'',selected,ids,active,jump,tab,other:baseline,fromFilters})
      start(nextTrip)
      lock(false);follow('');compare('')
    } else {
      if(wasDrive) {fold(false);clearStudy();fly({})}
      display(next==='overview'||next==='hiring'||next==='ownership'?'':'layers')
      if(!pinned){follow('');clearStudy()}
      if(next==='overview' && lens===next) {clear();reset()}
    }
    setManualLayer(false)
    setSkin(v=>({...v,lens:next,shade:lenses[next].shade,bubbles:'none'}))
    select('');dismiss();place(undefined)
  }
  function exitDrive() {
    if(!previous){chooseLens('overview');return}
    const {skin:prior,active,ids,selected,zip,jump,tab,other}=previous
    setSkin({...prior,day:skin.day});select(active)
    setFromFilters(previous.fromFilters)
    choose(ids);view(selected);follow(zip);lock(!!zip||!!site);compare(other);setTab(tab)
    display('');fold(false);place(undefined);expand(false);fly({...jump,restore:true})
  }
  function selectDots(keys:string[],from:typeof source='') {
    origin(from);relate(undefined)
    setFromFilters(panel==='filters')
    choose(keys);view(keys.length===1?keys[0]:'')
    display('');fold(false)
  }
  function cluster(g:AddressGroup) {
    if(!pinned){setSite(officeSite(g.at));follow(g.at.row.zip);lock(true)}
    setTour('')
    selectDots(g.dots.map(d=>d.row.id))
    relate({type:g.type,at:g.at})
    fly({points:g.dots.map(d=>d.point),zoom:g.type==='building'?16:14.6})
  }
  function pick(at:string,keys:string[],pt?:Point) {
    clearScreen(false);expand(false)
    if(trip) {
      const dot=data.byId.get(keys[0])
      if(dot && keys.length===1)start(updateDestination(trip,dot))
      else if(keys.length)selectDots(keys)
      return
    }
    setGlass(undefined)
    if(source&&keys.length===1&&ids.includes(keys[0])){view(keys[0]);return}
    if(pt&&validPoint(pt)&&!baseline&&(!keys.length||anchor)) {
      const dot=data.byId.get(keys[0])
      examine(dot?officeSite(dot):{point:pt,zip:at},range,mobile()||!!anchor)
      return
    }
    if(!at && !keys.length) {closeArea();display('');return}
    const compared=baseline&&index.byZip.get(at)
    if(compared){go(compared);return}
    if(at) {
      setTour('');follow(at);lock(true);setTab('market')
      const d=data.byId.get(keys[0])
      if(d)setSite(officeSite(d))
      else clearStudy()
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
    setGlass(undefined);dismiss();expand(false);fold(false)
    if(!pinned){follow('');clearStudy()}
    viewHistory(false)
    display(panel===next?'':next)
  }
  function browse(k:Theme) {
    clearStudy();dismiss();expand(false);setGlass(undefined)
    lock(false);follow('');compare('');fold(false);display('tours')
    setTopic(k)

  }
  const tourJump=useMemo(()=>panel==='tours'?
    {points:routeStops.map(t=>t.site.point),zoom:10.3,tour:true}:undefined,[panel,routeStops])
  function exploreStop(t:Stop) {
    const radius:Range={value:3,unit:'mi'}
    examine(t.site,radius,false)
    setAnchor(t.against);setTopic(t.kind);setTour(t.id)
    fly(visitSite(t.site,radius,t.against))
  }
  function discover(chosen?:Kind) {
    const k=chosen??(predicate||active?'mix':lens==='hiring'?'work':lens==='ownership'?'buy':lens==='overview'||lens==='market'?'space':'mix')
    setKind(k)
    if(k==='mix')toggle('discover')
    else browse(k==='work'?'training':k==='buy'?'equity':'affluent')
  }
  function reopen(w:Watch) {
    const original=w.site
    const dot=original.office&&data.byId.get(original.office)
    const moved=original.office&&(!dot||!sameSite(original,officeSite(dot)))
    const saved=moved?{point:original.point,zip:original.zip,label:'Saved point · Office pin changed'}:original
    if(trip)chooseLens('overview')
    setAnchor(undefined)
    examine(saved,w.range,false)
    fly(visitSite(saved,w.range))
  }
  const marked=notebook.mark
  const inspected=pinned&&!trip&&!panel&&!study.moving&&notebook.loaded?(detail?.row.zip||zip):''
  const inspectedId=detail?.row.id??site?.office
  // Returning from a panel (including Clear history) is not a new visit.
  const lastVisit=useRef('')
  useEffect(()=>{
    if(!pinned)lastVisit.current=''
    const key=[inspected,inspectedId,board.today].join('/')
    if(!inspected||lastVisit.current===key)return
    const timer=setTimeout(()=>{
      lastVisit.current=key
      marked(inspected,board.today,inspectedId)
    },450)
    return ()=>clearTimeout(timer)
  },[pinned,inspected,inspectedId,marked,board.today])
  // Deep links and the shared search can move the camera without replacing
  // the mounted map. A refresh cannot repeat the last external command.
  const commanded=useEffectEvent(()=>{
    if(target.key===focus)return
    setTour('');handle(target.key);clearScreen(false)
    const r=index.byZip.get(target.zip||'')
    const dot=data.byId.get(target.id)
    if(target.pin) {
      const pin=target.pin
      if(trip) {
        const end=target.end??'home'
        const t={...trip,[end]:{point:pin.point,label:pin.street?'Street estimate · '+pin.zip:'Custom '+end+' pin'}}
        start(t)
        if(reach&&end==='home')screen(true)
      } else examine({...pin,zip:pin.zip||pointZip(client,pin.point)})
    } else if(target.watch)reopen(target.watch)
    else if(target.action==='drive'||target.action==='reach') {
      chooseLens('drive',dot)
      if(target.action==='reach')reachMode(true)
    } else if(target.action==='study'&&dot) {
      if(trip)chooseLens('overview')
      examine(officeSite(dot),defaultRange)
    } else if(r) {
      if(trip && center(r.zip))start({...trip,home:{point:center(r.zip)!,label:'ZIP '+r.zip+' center'}})
      else go(r)
    } else if(dot) {
      if(trip)start(updateDestination(trip,dot))
      else if(anchor)examine(officeSite(dot))
      else if(baseline && index.byZip.has(dot.row.zip))go(index.byZip.get(dot.row.zip)!)
      else {
        follow(dot.row.zip);lock(true);setSite(officeSite(dot));setTab('market');selectDots([dot.row.id]);fly({points:[dot.point],zoom:14.6})
      }
    }
  })
  useEffect(()=>{commanded()},[target])
  // An explicitly pinned ZIP can be bookmarked or reloaded. Keep pointer
  // previews and private commute pins out of the address bar.
  const bookmark=!trip && !site && (baseline || (pinned && area?.zip)) || ''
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
      if(glass)setGlass(undefined)
      else if(more)expand(false)
      else if(clean)clearScreen(false)
      else if(placing)place(undefined)
      else if(panel)display('')
      else if(ids.length)dismiss()
      else if(anchor&&!trip)setAnchor(undefined)
      else if(baseline)compare('')
      else if(trip)fold(v=>!v)
      else closeArea()
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[dismiss,ids.length,placing,clean,panel,closeArea,baseline,trip,more,anchor,setAnchor,glass])
  const next=targets[(targets.findIndex(r=>r.zip===area?.zip)+1)%targets.length]
  const chosenArea=(site || area && current) && !stops.length && !trip && !panel
  const studyVisible=!!site&&!clean&&!trip&&!panel&&(!stops.length||!!source)
  // Keep the default surface and legend in step with a three-mile study.
  // A deliberate layer choice always takes precedence at a pinned location.
  const autoStudy=pinned&&!!site&&!trip&&!manualLayer&&skin.bubbles==='none'
  const overlay=showHistory?'none':panel==='tours'?themes[topic].shade:
    autoStudy&&activeStop?themes[activeStop.kind].shade:
    autoStudy&&skin.shade==='flow'&&range.unit==='mi'&&range.value===3?'localSupply':undefined
  const mapSkin:Skin=overlay?{...skin,shade:overlay,bubbles:'none'}:skin
  const officeRead=useMemo(()=>detail&&study.engine&&!trip?study.engine.measure({site:officeSite(detail),range:defaultRange}):undefined,[study.engine,detail,trip])
  const hideBrief=!!trip || !!panel || !!stops.length || !!chosenArea
  const list=(dots:Dot[],from:typeof source='')=>selectDots([...dots].sort((a,b)=>
    Number(b.highlight)-Number(a.highlight)||Number(ads.has(b.row.id))-Number(ads.has(a.row.id))||
    Number(b.bin.id==='equity')-Number(a.bin.id==='equity')||a.row.name.localeCompare(b.row.name)).map(d=>d.row.id),from)
  const siteRows=(dots:Dot[],reference=false)=>list(dots,reference?'reference':'current')
  return <main className="xp" data-day={skin.day} data-lens={lens} data-panel={panel} data-clean={clean} data-area={!!chosenArea} data-busy={hideBrief} data-glass={!!glass&&!trip&&!clean}>
    <Atlas inventory={data} skin={skin} bench={bench} saved={book.ids} current={clean?'':area?.zip||''} selected={selected}
      locked={pinned&&!!(area||site)||!!stops.length||!!panel||more} jump={reachView??tourJump??jump} hover={preview}
      addresses={addresses} group={cluster} office={d=>pick(d.row.zip,[d.row.id],d.point)}
      activeTheme={overlay}
      history={showHistory?notebook.visits:undefined}
      spotlights={source?ids:related?related.dots.map(d=>d.row.id):activeStop?stopOffices(activeStop,study.current.result?.dots??[]).map(d=>d.row.id):undefined}
      pockets={pockets} engine={study.engine} glass={!trip&&!clean?glass:undefined}
      setGlass={k=>{if(k){if(!pinned&&!stops.length)closeArea();display('');expand(false)}setGlass(k)}}
      inspect={s=>examine(s,{unit:'mi',value:3})}
      studyList={!!source} probe={studyVisible?site:undefined} anchor={studyVisible?anchor:undefined} shape={studyVisible?study.current.result?.shape.area:undefined}
      comparison={studyVisible&&!study.waiting?study.reference.result?.shape.area:undefined} onMoveSite={moveSite} pick={pick} reset={reset} change={change}
      radius={pinned&&tab==='nearby'&&!baseline} panel={(!!panel&&!pinned&&panel!=='tours'&&!showHistory)||!!glass&&hideBrief}
      within={screening?within:undefined} trip={trip} route={status.route} placing={placing} place={drop} compact={compact} sites={sites}
      tourStops={panel==='tours'?routeStops:undefined} openStop={exploreStop}
      stories={highlights} visit={go} ads={adIds} compare={baseline} clean={clean} toggleClean={()=>clearScreen(!clean)}
      brief={visible=>panel!=='tours'&&<Brief personal={<BriefButton review={review} open={()=>toggle('brief')}/>} totals={totals} inventory={data} lens={lens} jobNote={jobNote} discover={discover} choose={chooseLens}
        clear={clear} filtering={!!filterN} ads={ads} visible={visible} list={list}
        shift={bounds=>{reset();if(bounds)fly({points:bounds,overview:true,zoom:11.6})}}/>}/>
    {!clean&&<>
      {!trip&&<>
        <div className="xp-tools">
          <button className="xp-glass" aria-label="Map key and layers" aria-expanded={panel==='layers'} onClick={()=>toggle('layers')}><Layers/><span>Layers</span></button>
          <button className="xp-glass" aria-label="Filters" aria-expanded={panel==='filters'} onClick={()=>toggle('filters')}><SlidersHorizontal/><span>Filters</span>{filterN>0&&<b>{filterN}</b>}</button>
          <button className="xp-glass" aria-label="Drive time" onClick={()=>chooseLens('drive')}><CarFront/><span>Drive time</span></button>
        </div>
        {!showHistory&&panel!=='tours'&&<MiniLegend skin={mapSkin} inventory={data} bench={bench} open={()=>toggle('layers')} current={area?.zip} at={site?range.unit==='mi'&&range.value===4?study.current.result?.ratio??null:null:undefined}/>}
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
      {studyVisible&&site&&<SiteGuide hidden={!!stops.length} key="site" control={study}
            tour={activeStop?<TourStep current={activeStop} items={routeStops} open={exploreStop} back={()=>browse(topic)}
              results={stopOffices(activeStop,study.current.result?.dots??[])} list={siteRows}/>:undefined} inventory={data} ads={ads} bench={bench} jobNote={jobNote} list={siteRows}
            pinned={pinned} compact={compact} toggle={()=>{fold(!compact);lock(true)}} close={closeArea} home={homeHere}
            lock={v=>{lock(v);if(!v){fold(false);if(range.unit==='min')setRange(defaultRange)}}}
            zip={area?()=>{clearStudy();go(area)}:undefined}
            zoom={()=>{lock(true);fly(visitSite(site,range,anchor))}}
            pockets={pockets} peer={s=>{
              const r={unit:'mi',value:3} as const
              setAnchor(site);examine(s,r,false);fly(visitSite(s,r,site))
            }}
            swap={()=>{if(anchor){setAnchor(site);moveSite(anchor,false)}}}
            choose={s=>examine(s)} scale={r=>examine(site,r)}/>}
      {panel==='layers'?<Legend skin={mapSkin} inventory={data} bench={bench} change={change} active={active} ads={ads}
        select={chooseGroup} traits={traits} pair={v=>{setTraits(v);select('');dismiss();if(!pinned){follow('');clearStudy()}}}
        toggle={()=>display('')} jobNote={jobNote}/>:
      panel==='filters'?<FilterPanel value={filter} set={setFilter} reset={clear} clearGroup={()=>chooseGroup('')} close={()=>display('')} inventory={data} jobNote={jobNote}
        list={()=>list(data.dots.filter(d=>!filterN&&!active||d.highlight))}/>:
      panel==='brief'?<Research review={review} ads={ads} tours={tours} go={z=>{const r=index.byZip.get(z);if(r){closeArea();go(r)}}}
        list={keys=>{
          const dots=keys.flatMap(k=>data.byId.get(k)??[])
          if(!dots.length)return
          closeArea();list(dots,'brief');lock(true);follow(dots[0].row.zip)
          fly({points:dots.map(d=>d.point),zoom:14.6})
        }} stop={exploreStop} close={()=>display('')} history={showHistory} mapHistory={v=>{
          viewHistory(v)
          if(v) {
            const seen=notebook.visits.flatMap(s=>center(s.zip)?[center(s.zip)!]:[])
            fly({points:seen.length?seen:index.regions.flatMap(r=>center(r.zip)?[center(r.zip)!]:[]),zoom:10.1})
          }
        }}/>:
      panel==='tours'?<MarketTours all={tours} kind={topic} select={browse} open={exploreStop} close={()=>display('')} filtered={!!filterN}
        count={pockets?.samples.length??0} loading={!pockets&&!study.failed} retry={()=>void study.reload()} failed={study.failed}
        zips={()=>display('discover')} jobNote={jobNote}/>:
      panel==='discover'?<Discover local={()=>browse(topic)} all={insights} initial={kind} visit={go} jobNote={jobNote} close={()=>display('')}/>:
      stops.length?<OfficeGuide fromBrief={source==='brief'} check={source&&source!=='brief'?study[source].check:undefined} addresses={addresses} related={related} cluster={!trip?cluster:undefined} dots={stops} chosen={detail} choose={id=>{
          view(id)
          if(id && !pinned && !trip) {follow(data.byId.get(id)?.row.zip||'');lock(true);setTab('market')}
        }} analyze={trip?undefined:d=>examine(officeSite(d),defaultRange)} measurement={officeRead} back={dismiss} returnTo={source==='brief'?()=>toggle('brief'):fromFilters?()=>toggle('filters'):undefined} ads={ads} traits={traits} lens={lens}
          site={sites.get(selected)} showSite={dots=>{selectDots(dots.map(d=>d.row.id));view(selected);fly({points:dots.map(d=>d.point),zoom:13})}}
          drive={d=>chooseLens('drive',d)} zoom={d=>fly({points:[d.point],zoom:15})}/>:
        trip?<Commuter reach={reach} results={results} mode={reachMode} jobNote={jobNote}
          select={dot=>start(updateDestination(trip,dot))}
          clear={()=>{planner.clear();exitDrive()}}
          trip={trip} status={status} setting={placing} place={arm} schedule={schedule} update={update}
          reset={()=>{const t=exampleTrip();if(t){planner.clear();start(t)}}} fit={()=>{
            if(reach) {fold(false);recenter(n=>n+1)}
            else fly(fitTrip(trip))
          }}
          change={planTrip} restore={start} compact={compact} toggle={()=>fold(!compact)}/>:
          site?null:
          current && area?<AreaGuide analyze={center(area.zip)?()=>examine({point:center(area.zip)!,zip:area.zip,label:area.zip+' ZIP center'},defaultRange):undefined} inventory={data} signal={current} bench={bench} lens={lens} locked={pinned}
            lock={v=>{follow(area.zip);lock(v);if(!v){fold(false);setTab('market')}}} compact={compact} toggle={()=>{fold(!compact);lock(true)}}
            other={index.byZip.get(baseline)} compare={v=>{compare(v);lock(!v);follow(area.zip);setTab('market')}} chooseArea={go}
            zoom={()=>{lock(true);fly(visitArea(area,tab==='nearby'||['flow','reach','balance'].includes(shade)))}}
            tab={tab} setTab={inspect} ads={ads} list={list}
            offices={key=>list(data.dots.filter(p=>p.row.zip===area.zip&&(!key||p.bin.id===key)))}
            next={next?()=>go(next):undefined} jobNote={jobNote} shade={skin.shade} shadeBy={shade=>change({shade})} close={closeArea}/>:
          <GuidePrompt open={()=>{if(next)go(next);else discover()}} preview={highlights[0]}/>}
      {trip && !stops.length && <div className="xp-route-help xp-glass">
        {placing?<><b>Tap to place {placing}</b><button className="xp-link" onClick={()=>arm(undefined)}>Cancel<X size={14}/></button></>:
          <><CarFront size={16}/>{reach?'Drag home or tap an office':'Drag pins or tap an office'}<button className="xp-icon" aria-label="Exit drive planner" onClick={exitDrive}><X size={16}/></button></>}
      </div>}
    </>}
  </main>
}
