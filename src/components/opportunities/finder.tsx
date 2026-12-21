'use client'

import {Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {useSearchParams} from 'next/navigation'
import dynamic from 'next/dynamic'
import {useQueryClient} from '@tanstack/react-query'
import {Bookmark, BriefcaseBusiness, Check, Compass, KeyRound, Menu, RotateCw, Search, X} from 'lucide-react'
import {useLiveDirectory} from '@/lib/hooks/use-live-directory'
import {useShortlist, type Shortlist} from '@/lib/directory/shortlist'
import {markets} from '@/lib/directory/markets'
import type {DirectorySnapshot} from '@/lib/directory/live-directory'
import {createIndex, previewRules, recommend, withAds, type Preferences} from '@/lib/opportunities/recommend'
import {defaultTheme, mapData, type Theme} from '@/lib/opportunities/colors'
import {OfficeDetail} from '../directory/office-detail'
import {Brand} from '../directory/brand'
import {About} from '../directory/live-summary'
import {FinderContext, type Editor, type Sheet} from './context'
import {JobsProvider} from '../jobs/feed'
import {usePlanner} from '../explore/use-planner'
import {DriveMatches} from './drive-matches'
import {useNotebook} from '../explore/use-notebook'
import type {ExploreTarget} from '../explore/explore'
import type {Watch} from '@/lib/explore/notebook'
import {useBoard} from '../jobs/use-board'
import {markSeen} from '@/lib/jobs/brief'
import {Dashboard} from '../jobs/dashboard'
import {Lakefront} from '../jobs/brief'
import {JobFilters} from '../jobs/filters'
import {jobMap} from '@/lib/jobs/map'
import type {Flag} from '@/lib/jobs/board'
import {useDrives, usePersonal, type Journal} from './hooks'
import {PreferenceSheet, Tuning, editors} from './preferences'
import {FitSummary} from './office'
import {Results} from './results'
import {RegionMap} from './region-map'
import {ColorSheet} from './map-keys'
import {CompareSheet, MethodSheet, MenuSheet, OfficeSheet, PinSheet, RoleSheet, SavedSheet, SearchSheet} from './sheets'

function LoadingMap() {
  return <div className="of-arrival">
    <Lakefront/>
    <strong>Mapping Chicagoland…</strong>
    <i aria-hidden="true"/>
  </div>
}
const Explore=dynamic(()=>import('../explore/explore'),{ssr:false,loading:()=><div className="of-loading" role="status"><LoadingMap/></div>})

function Waiting({error,retry}: {error?:boolean;retry?:()=>void}) {
  return <div className="directory-app finder" data-explore="true">
    <div className="of-header"><Brand/></div>
    <section className="of-loading" role="status">{error ? <>
      <h2>Directory unavailable</h2><p>Your saved work stays in this browser.</p>
      <button className="of-primary" onClick={retry}><RotateCw size={16}/>Retry</button></> :
      <LoadingMap/>}</section>
  </div>
}

type Changes = Record<string,string | null>
function inAtlas(params:Pick<URLSearchParams,'has'|'get'>) {
  if(params.has('explore'))return params.get('explore')==='1'
  return !params.has('hiring') && !params.has('area') && !params.has('map') &&
    !['roles','quick','colors','list','practice','payment','drive','job-filters','area','compare','method'].includes(params.get('sheet')||'')
}
function navigate(changes:Changes, layer?:string, replace=false) {
  const url = new URL(location.href)
  const onMap=inAtlas(url.searchParams)
  for (const [k,v] of Object.entries(changes)) {
    if (v) url.searchParams.set(k,v)
    else url.searchParams.delete(k)
  }
  if(!('explore' in changes) && onMap!==inAtlas(url.searchParams))url.searchParams.set('explore',onMap?'1':'0')
  if(!inAtlas(url.searchParams))url.searchParams.delete('guide')
  if (layer && !replace) history.pushState({finderLayer:layer},'',url)
  else history.replaceState(layer ? {finderLayer:layer} : null,'',url)
}
const clearOverlay = {sheet:null,office:null}
function closeLayer(layer:string, changes:Changes) {
  if (history.state?.finderLayer === layer) history.back()
  else navigate(changes)
}

interface Props {
  data:DirectorySnapshot
  book:Shortlist
  journal:Journal
  retry:()=>void
  stale:boolean
  refreshing:boolean
}
function Ready({data,book:sourceBook,journal,retry,stale,refreshing}:Props) {
  const params = useSearchParams()
  // A plain visit always opens the atlas. Old job-board, area and wide-map
  // links still resume their respective workspaces. Opening a dialog over
  // the atlas must never unmount the map or discard a pinned area.
  const exploring=inAtlas(params)
  const wide = !exploring && params.get('map') === '1'
  const office = params.get('office') || ''
  const zip = exploring ? '' : params.get('area') || ''
  const sheet = params.get('sheet') as Sheet | null
  const editor = sheet && Object.hasOwn(editors,sheet) ? sheet as Editor : null
  const [draft,edit] = useState<Preferences>()
  const [notice,announce] = useState('')
  const [hover,setHover] = useState('')
  const [pins,setPins] = useState<string[]>([])
  const [choice,color] = useState<Theme>()
  const notebook=useNotebook()
  const [target,setTarget] = useState<ExploreTarget>(()=>{
    const guide=params.get('guide')||''
    return exploring && /^\d{5}$/.test(guide)?{id:'',key:1,zip:guide}:{id:'',key:0}
  })
  const [resume,setResume] = useState(journal.value.recent)
  const [role,setRole] = useState<{office:string;job:string}>()
  const feed = useRef<HTMLElement>(null)
  const layout = useRef<HTMLDivElement>(null)
  const scroll = useRef(0)
  const previous = useRef(zip)
  const {value,store} = journal
  const saved = value.prefs
  const hiring=!exploring && params.get('hiring')==='1'
  const configured=editor && draft ? draft : saved
  const prefs=useMemo(()=>hiring && configured.goal!=='job'?{...configured,goal:'job' as const}:configured,[configured,hiring])
  const includeNearby=exploring || prefs.nearby
  const directory = useMemo(()=>createIndex({visible:data.visible,zips:data.zips,plans:data.plans,guide:data.guide},includeNearby),
    [data.visible,data.zips,data.plans,data.guide,includeNearby])
  const index = useMemo(()=>({...directory,handled:new Set(Object.keys(sourceBook.stages)
    .filter(id=>directory.byId.has(id) && sourceBook.stages[id]!=='interested'))}),[directory,sourceBook.stages])
  const planner=usePlanner(data.visible,prefs)
  function investigate(id:string,action:'drive'|'study'|'reach') {
    setTarget(prev=>({id,key:prev.key+1,action}))
    navigate({...clearOverlay,explore:'1',hiring:null,guide:null})
  }
  const homes = (!exploring && prefs.home) || editor === 'drive' ? prefs.homes : []
  const screens = useDrives(index, homes, prefs.avoidTolls)
  const times = screens[prefs.home]?.times
  const base = useMemo(()=>recommend(index,prefs,times),[index,prefs,times])
  const theme = hiring?'hiring':(editor && draft ? undefined : choice) || defaultTheme(prefs)
  const preview = theme.startsWith('fact_') ? index.byOption.get(theme.slice(5)) : undefined
  const board=useBoard(base,prefs,sourceBook,hiring?zip:'')
  const useAds=!!board.featured && !hiring
  const search = useMemo(()=>{
    if(preview) return recommend(index,previewRules(prefs,preview.id),times)
    if(!useAds) return base
    const ranks=new Map([...board.results.offices.keys()].map((id,i)=>[id,i]))
    return withAds(base,prefs,ranks)
  },[index,prefs,times,preview,base,useAds,board.results.offices])
  const {picks,today}=board
  const noteReview=useCallback((job?:string)=>{
    if(!job || !picks.some(p=>p.match.ad.id===job)) return
    const review=markSeen(value.review,today,job)
    if(review!==value.review) store({review})
  },[picks,today,value.review,store])
  const book={...sourceBook,toggle:(id:string,job?:string)=>{
    if(job && !sourceBook.jobs[id]?.ids.includes(job)) noteReview(job)
    sourceBook.toggle(id,job)
  }}
  const dots = useMemo(()=>hiring?jobMap(base,board.results,board.settings):mapData(theme,base,prefs),
    [theme,base,prefs,hiring,board.results,board.settings])
  const current = office && data.visible.find(o=>o.location_id===office) || undefined
  const last = index.byId.get(resume)
  const savedCount = book.ids.size + value.areas.length + value.searches.length + notebook.watches.length
  function revisit(watch:Watch) {
    setTarget(prev=>({id:'',key:prev.key+1,watch}))
    navigate({...clearOverlay,explore:'1',hiring:null,guide:null})
  }
  const area = current && search.byZip.get(current.zip || '')?.market ||
    (current ? markets(data.zips,data.visible).find(m=>m.zip===current.zip) : undefined)
  const notify=useCallback((text:string)=>announce(text),[])
  useEffect(()=>{
    if (!notice) return
    const t=setTimeout(()=>announce(''),2700)
    return ()=>clearTimeout(t)
  },[notice])
  useEffect(()=>{if (!editor) edit(undefined)},[editor])
  const top = useCallback(()=>{
    feed.current?.scrollTo({top:0,behavior:'instant'})
    layout.current?.scrollTo({top:0,behavior:'instant'})
  },[])
  const show = useCallback((name: Sheet)=>{
    announce('')
    if (Object.hasOwn(editors,name)) edit(saved)
    const fromMenu=sheet==='menu'
    navigate({sheet:name,office:null},fromMenu && history.state?.finderLayer!=='sheet' ? undefined : 'sheet',fromMenu)
  },[saved,sheet])
  const close=useCallback(()=>closeLayer('sheet',{sheet:null}),[])
  const open=useCallback((id:string,job?:string)=>{
    announce('')
    setRole(job?{office:id,job}:undefined)
    noteReview(job)
    setResume('')
    store({recent:id,recentJob:job})
    const url = new URL(location.href)
    if (url.searchParams.get('office')) {
      url.searchParams.set('office',id)
      history.replaceState({finderLayer:history.state?.finderLayer},'',url)
    } else navigate({office:id},'office')
  },[store,noteReview])
  const focus=useCallback((id:string,job?:string)=>{
    if (!index.byId.has(id) && data.visible.some(o=>o.location_id===id)) store({prefs:{...saved,nearby:true}})
    setTarget(prev=>({key:prev.key+1,id,job}))
    navigate(exploring?clearOverlay:{...clearOverlay,map:window.innerWidth<=800?'1':new URLSearchParams(location.search).get('map')})
    top()
  },[top,data.visible,index,saved,store,exploring])
  const selectArea=useCallback((areaZip:string)=>{
    setHover('')
    if(exploring) {
      setTarget(prev=>({key:prev.key+1,id:'',zip:areaZip}))
      navigate(clearOverlay)
      return
    }
    setTarget(prev=>({key:prev.key+1,id:''}))
    if (!areaZip) {
      if (history.state?.finderLayer === 'area') history.back()
      else navigate({area:null,map:null,...clearOverlay})
      return
    }
    if (!index.byZip.has(areaZip) && data.zips.some(z=>z.zip===areaZip && z.nearby)) store({prefs:{...saved,nearby:true}})
    store({lastArea:areaZip})
    const changes={area:areaZip,map:null,...clearOverlay}
    if (zip || sheet || office || wide) navigate(changes)
    else navigate(changes,'area')
    top()
  },[index,data.zips,store,saved,zip,sheet,office,wide,top,exploring])
  const click=useCallback((ids:string[])=>{
    if (ids.length===1) open(ids[0])
    else if (ids.length) {setPins(ids);show('pin')}
  },[open,show])
  function toggle() {
    if (wide) closeLayer('map',{map:null})
    else navigate({map:'1'},'map')
  }
  useEffect(()=>{
    if (!zip && previous.current && scroll.current) {
      const y=scroll.current
      requestAnimationFrame(()=>{const el=window.innerWidth<=800 ? layout.current : feed.current;if (el) el.scrollTop=y})
    }
    previous.current=zip
  },[zip])
  const remember = (y:number) => {if (!zip && !wide && !editor) scroll.current=y}
  const apply=useCallback((next:Preferences)=>{
    announce('')
    setResume('')
    store({prefs:next})
    color(undefined)
    setHover('')
    setTarget(prev=>({key:prev.key+1,id:''}))
    edit(undefined)
    if (exploring || (hiring && (next.goal==='scout' || sheet==='quick'))) navigate({...clearOverlay,explore:'0',hiring:null,area:null,map:null})
    else if (sheet && !zip && !office && !wide && history.state?.finderLayer==='sheet') history.back()
    else if (sheet || zip || office) navigate({...clearOverlay,area:null,map:null})
    scroll.current=0
    top()
  },[store,sheet,zip,office,wide,top,hiring,exploring])
  function jobView(on:boolean,flag?:Flag) {
    if(on && saved.goal!=='job') store({prefs:{...saved,goal:'job'}})
    if(flag) board.change({flags:[flag],practice:'all',radius:0,minimum:0})
    setTarget(prev=>({key:prev.key+1,id:''}))
    color(undefined)
    setHover('')
    setResume('')
    const next={...clearOverlay,explore:'0',hiring:on?'1':null,map:null,area:null}
    if(!on && history.state?.finderLayer==='jobs' && !sheet && !zip && !wide) history.back()
    else navigate(next,on?'jobs':undefined,!!sheet)
    top()
  }
  function saveArea(id:string) {
    const active=value.areas.includes(id)
    store({areas:active?value.areas.filter(a=>a!==id):[id,...value.areas]})
    notify(active?'Area removed':(index.byZip.get(id)?.name || id)+' saved')
  }
  useEffect(()=>{
    const listener=(e:KeyboardEvent)=>{
      if (document.querySelector('dialog[open]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k') {
        e.preventDefault();show('search')
      }
      if (e.key==='Escape') {
        if (wide) closeLayer('map',{map:null})
        else if (zip) selectArea('')
      }
    }
    window.addEventListener('keydown',listener)
    return ()=>window.removeEventListener('keydown',listener)
  },[show,wide,zip,selectArea])
  const date=data.edition?.asOf || ''
  const isJob=prefs.goal==='job'
  function resumeGoal(goal:Preferences['goal']) {
    if(exploring && prefs.goal===goal) {
      setTarget({key:0,id:''})
      navigate({...clearOverlay,explore:'0'})
      requestAnimationFrame(()=>{
        const host=window.innerWidth<=800?layout.current:feed.current
        if(host)host.scrollTop=scroll.current
      })
    } else if(exploring || prefs.goal!==goal)apply({...prefs,goal})
    else if(hiring)jobView(false)
  }
  const modes=<div className="of-goal" role="group" aria-label="Your goal">
    <button type="button" aria-pressed={exploring} onClick={()=>{
      if(!exploring) {
        setTarget({key:0,id:''})
        setHover('')
        navigate({...clearOverlay,explore:'1'},'explore')
      }
    }}><Compass size={17}/>Explore</button>
    <button type="button" aria-pressed={!exploring && isJob} onClick={()=>resumeGoal('job')}><BriefcaseBusiness size={17}/>Find a job</button>
    <button type="button" aria-pressed={!exploring && !isJob} onClick={()=>resumeGoal('scout')}><KeyRound size={17}/>Scout ownership</button>
  </div>
  function chooseTheme(next?:Theme) {
    if(next==='hiring') {jobView(true);return}
    if(hiring || exploring) navigate({...clearOverlay,explore:'0',hiring:null})
    color(next)
    setHover('')
    setResume('')
    if (next?.startsWith('fact_') || preview) {
      setTarget(prev=>({id:'',key:prev.key+1}))
      top()
    }
  }
  return <FinderContext.Provider value={{index,search,prefs,board,hiring,jobView,preview,endPreview:()=>chooseTheme(),journal,book,screens,date,selectArea,open,show,close,top,focus,
    setHover,hover,apply,saveArea,notify,notebook,revisit,stale,planner,investigate,
    locate:(pin,end)=>{setTarget(prev=>({key:prev.key+1,id:'',pin,end}));navigate(clearOverlay)}}}>
    <div className="directory-app finder finder-ready" data-wide={wide} data-hiring={hiring} data-explore={exploring} data-edition={data.edition?.revision}>
      <header className="of-header"><Brand/>{modes}
        <button type="button" className="of-search" aria-label="Search practices and areas" onClick={()=>show('search')}>
          <Search size={18}/><span>{exploring?'Search practices, addresses or ZIPs':'Search practices, cities or ZIPs'}</span><kbd>⌘ K</kbd></button>
        <div className="of-header-actions">
          <button className="of-saved-button" onClick={()=>show('saved')}><Bookmark size={18}/>Saved{!!savedCount && <b>{savedCount}</b>}</button>
          <button className="of-menu-button" onClick={()=>show('menu')} aria-label="More tools"><Menu size={21}/></button>
        </div>
      </header>
      {(stale || book.failed || journal.failed || notebook.failed) && <div className="dir-alert" role="alert">
        {stale && <>Refresh unavailable. Showing the last successful load. <button className="of-link" onClick={retry}>Retry</button></>}
        {(book.failed || journal.failed || notebook.failed) && <>Browser storage unavailable. Changes may disappear after reload.</>}
      </div>}
      {exploring?<Explore target={target}/>:<>
      <section className="of-toolbar" aria-label="Your search">
        <Tuning/>
        <button className="of-link of-compare-link" onClick={()=>show('compare')}>Compare areas</button>
      </section>
      <main className="of-layout" ref={layout} onScroll={e=>{if (window.innerWidth<=800) remember(e.currentTarget.scrollTop)}}>
        <section ref={feed} aria-label="Recommendations" className="of-feed" onScroll={e=>{if (window.innerWidth>800) remember(e.currentTarget.scrollTop)}}>
          {last && !zip && !hiring && <div className="of-returning">
            <button onClick={()=>open(last.id,value.recentJob)}>Resume · <strong>{last.name}</strong></button>
            <button onClick={()=>setResume('')} aria-label="Dismiss last visit"><X size={15}/></button>
          </div>}
          {planner.enabled && !planner.plan?.home.example && <DriveMatches zip={zip}/>}
          {hiring?<Dashboard zip={zip}/>:<Results zip={zip}/>}
        </section>
        <RegionMap theme={theme} data={dots} zip={zip} wide={wide} toggle={toggle} click={click}
          selection={office} focusId={hiring && !board.results.offices.has(target.id)?'':target.id}
          focusJob={target.job} focusKey={target.key} clearFocus={()=>setTarget(prev=>({key:prev.key+1,id:''}))}/>
      </main>
      </>}
      {!!notice && !office && !sheet && <div className="of-toast" role="status"><Check size={18}/><span>{notice}</span>
        <button onClick={()=>{announce('');show('saved')}}>View saved</button>
        <button aria-label="Dismiss" onClick={()=>announce('')}><X size={15}/></button></div>}
      <>
        {editor && <PreferenceSheet key={editor} editor={editor} p={prefs} change={edit} drives={screens}/>}
        {sheet==='search' && <SearchSheet exploring={exploring}/>}
        {sheet==='saved' && <SavedSheet offices={data.visible}/>}
        {sheet==='method' && <MethodSheet/>}
        {sheet==='pin' && <PinSheet ids={pins}/>}
        {sheet==='menu' && <MenuSheet exploring={exploring}/>}
        {sheet==='list' && <OfficeSheet/>}
        {sheet==='roles' && <RoleSheet/>}
        {sheet==='job-filters' && <JobFilters/>}
        {sheet==='compare' && <CompareSheet zip={zip}/>}
        {(sheet==='colors' || sheet==='quick') && <ColorSheet key={sheet} openQuick={sheet==='quick'} theme={theme} data={dots} choose={chooseTheme}/>}
        {sheet==='about' && <About data={data} close={close} review={()=>location.assign('/directory?tab=review')} refresh={retry} refreshing={refreshing}/>}
      </>
      {office && <OfficeDetail key={office} office={current} offices={data.visible} plans={data.plans || {}} market={area} book={book}
        selectedJob={role?.office===office?role.job:undefined}
        open={open} close={()=>closeLayer('office',{office:null})} map={o=>focus(o.location_id!,role?.office===office?role.job:undefined)} area={selectArea}
        summary={!exploring && index.byId.has(office) ? <FitSummary row={index.byId.get(office)!}/> : undefined}/>}
    </div>
  </FinderContext.Provider>
}

function Finder() {
  const live=useLiveDirectory(true,true)
  const client=useQueryClient()
  const onMap=inAtlas(useSearchParams())
  useEffect(()=>{
    if(!onMap)return
    void import('../explore/atlas').then(m=>m.prepareAtlas(client)).catch(()=>{})
  },[client,onMap])
  const book=useShortlist()
  const journal=usePersonal()
  const retry=()=>void live.refetch()
  return <JobsProvider offices={live.data?.visible}>
    {!live.data || !journal.loaded?<Waiting error={live.isError || live.stale} retry={retry}/>:
      <Ready data={live.data} book={book} journal={journal} retry={retry} stale={live.stale} refreshing={live.isFetching}/>}
  </JobsProvider>
}

export function OpportunityFinder() {
  return <Suspense fallback={<Waiting/>}><Finder/></Suspense>
}
