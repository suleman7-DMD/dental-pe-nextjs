'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowDownUp, ArrowRight, Bookmark, BriefcaseBusiness, ChevronDown, Download, MapPin, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react'
import { useLiveDirectory } from '@/lib/hooks/use-live-directory'
import type { LiveOffice } from '@/lib/directory/live-directory'
import { shortDate } from '@/lib/directory/edition'
import { downloadCsv, officeCsv } from '@/lib/directory/explore'
import { accepts, byOffice, facets, filterParams, officeIndex, officeSearch, parseSelection, sorts,
  toggleChoice, type SortBy } from '@/lib/directory/filters'
import { markets, number } from '@/lib/directory/markets'
import { useShortlist, stages } from '@/lib/directory/shortlist'
import { About } from './live-summary'
import { OfficeList } from './office-list'
import { OfficeDetail } from './office-detail'
import { JobsProvider } from '../jobs/feed'
import { FilterPanel, type Filters } from './filters'
import { Navigation, path, update, type View } from './navigation'

const PracticeMap = dynamic(() => import('@/app/job-market/_components/practice-density-map').then(m => m.PracticeDensityMap),
  {ssr:false, loading:() => <div className="dir-loading" role="status">Loading map…</div>})
const ReviewList = dynamic(() => import('./coverage').then(m => m.ReviewList))
const ZipComparison = dynamic(() => import('./zip-comparison').then(m => m.ZipComparison))

function getView(tab:string | null):View {
  if (tab === 'map' || tab === 'saved' || tab === 'review') return tab
  if (tab === 'overview' || tab === 'analytics' || tab === 'zips') return 'zips'
  return 'directory'
}

function SearchField({query,review=false}:{query:string;review?:boolean}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current && ref.current.value !== query) ref.current.value = query
  },[query])
  useEffect(() => {
    const listen = (e:KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        ref.current?.focus()
        ref.current?.select()
      }
    }
    window.addEventListener('keydown',listen)
    return () => window.removeEventListener('keydown',listen)
  },[])
  const edit = (text:string) => update({q:text.slice(0,160),pin:null})
  return <label className="dir-input dir-search">
    <Search/>
    <input type="text" inputMode="search" ref={ref} autoComplete="off" maxLength={160}
      aria-label={review?'Search leads':'Search directory'} defaultValue={query}
      placeholder={review?'ZIP, address or lead ID':'Name, city, ZIP or phone'} onChange={e => edit(e.target.value)}
      onKeyDown={e => {if (e.key==='Escape') edit('')}}/>
    {query ? <button aria-label="Clear search" className="dir-icon" onClick={() => {edit('');ref.current?.focus()}}><X/></button>
      : <kbd aria-hidden>⌘ K</kbd>}
  </label>
}

function Workspace() {
  const params = useSearchParams()
  const search = params.toString()
  const view = getView(params.get('tab'))
  const map = view==='map', saved=view==='saved', zipView=view==='zips', review=view==='review'
  const query = (params.get('q') || '').slice(0,160)
  const zip = params.get('zip') || '', city=params.get('city') || ''
  const pin = map ? params.get('pin') : null
  const officeId = params.get('office')
  const withSaved = saved || params.get('saved')==='1'
  const stage = params.get('stage')
  const book = useShortlist()
  const [filter,show] = useState('')
  const [sort,order] = useState<SortBy>('name')
  const [reverse,flip] = useState(false)
  const live = useLiveDirectory(true)
  const data = live.data
  const office = data?.visible.find(p => p.location_id===officeId)
  const groups = useMemo(() => facets(data?.plans || {}),[data?.plans])
  const selection = useMemo(() => parseSelection(groups,new URLSearchParams(search)),[search,groups])
  const selected = groups.flatMap(g => g.options.filter(o => selection[g.key]?.includes(o.id)).map(o => ({...o,key:g.key})))
  const near = useMemo(() => new Set(data?.zips.filter(z => z.nearby).map(z => z.zip)), [data?.zips])
  const focusZip = pin && data?.visible.find(p => p.location_id===pin)?.zip
  const expanded = params.get('nearby')==='1' || params.get('location')==='Chicagoland + nearby' ||
    near.has(zip || focusZip || '') || (withSaved && params.get('nearby')!=='0' && !zip && !city && data?.visible.some(p => book.ids.has(p.location_id!) && near.has(p.zip!))) || false
  const index = useMemo(() => (data?.visible || []).map(p => officeIndex(p,data?.plans || {})),[data?.visible,data?.plans])
  const activeSaved = useMemo(() => index.filter(r => book.ids.has(r.office.location_id!)),[index,book.ids])
  const results = useMemo(() => {
    const search = officeSearch(query)
    return (withSaved ? activeSaved : index).filter(e => search(e) && (!withSaved || !stage ||
      (book.stages[e.office.location_id!] || 'interested')===stage))
  },[withSaved,activeSaved,index,query,book.stages,stage])
  const matches = useMemo(() => {
    const choices=Object.values(selection)
    return results.filter(e => (!zip || e.office.zip===zip) && (!city || e.office.city===city) && accepts(e,choices))
  },[results,selection,zip,city])
  const rows = useMemo(() => matches.filter(e => expanded || !near.has(e.office.zip!)).sort(byOffice(sort,reverse)),
    [matches,expanded,near,sort,reverse])
  const offices = useMemo(() => rows.map(r => r.office),[rows])
  const all = useMemo(() => data?.visible.filter(p => expanded || !near.has(p.zip!)) ?? [],[data?.visible,expanded,near])
  const allMarkets = useMemo(() => markets(data?.zips || [],data?.visible || []),[data?.zips,data?.visible])
  const areas = useMemo(() => allMarkets.filter(z => expanded || !z.nearby),[allMarkets,expanded])
  const selectedZips = new Set((params.get('compare') || '').split(','))
  const chosen = areas.filter(z => selectedZips.has(z.zip)).slice(0,4)
  const extra = !expanded && (withSaved || query || city || selected.length) ? matches.length-rows.length : 0
  const hasFilters = !!(selected.length || zip || city || query || (withSaved && !saved) || stage || expanded)
  const reset = {...filterParams(groups,{}),owner:null,zip:null,q:null,city:null,location:null,pin:null,
    web:null,geo:null,office:null,unlisted:null,unavailable:null,saved:null,stage:null}
  const filterKey = [query,zip,city,expanded,withSaved,stage,selected.map(o => o.id).join(','),sort,reverse].join('|')
  const open = (id:string) => update({office:id},!officeId)
  const close = () => window.history.state?.officePanel ? window.history.back() : update({office:null})
  const toMap = (p:LiveOffice) => {
    const keep = rows.some(r => r.office.location_id===p.location_id)
    update({...(!keep ? reset : {}), tab:'map',pin:p.location_id!,office:null,
      saved:keep && withSaved ? '1' : null,nearby:expanded || near.has(p.zip!) ? '1' : null},true)
  }
  const toZip = (z:string,onMap=false) => update({...reset,zip:z,tab:onMap?'map':null,
    nearby:near.has(z) ? '1' : null},true)
  const seeArea = (z:string) => update({...reset,tab:'zips',compare:z,nearby:near.has(z)?'1':null},true)
  const go = (target:View) => {
    const keep = (view==='directory'||map||saved) && (target==='directory'||target==='map')
    return path(search,{...(keep ? {} : reset),tab:target==='directory' ? null : target,
      saved:keep && withSaved && target==='map' ? '1' : null,
      stage:keep && withSaved && target==='map' ? stage : null,office:null,pin:null,about:null})
  }
  const apply = ({selection,city,zip,nearby}:Filters) => {
    update({...filterParams(groups,selection),city,zip,web:null,pin:null,nearby:nearby?'1':withSaved?'0':null,location:null})
    show('')
  }
  const title = saved ? 'Saved offices' : map ? 'Practice map' : 'Practice directory'
  const onSort = (key:SortBy) => {order(key);flip(sort===key && !reverse)}
  const visibleZips = new Set(rows.map(r => r.office.zip)).size
  const date = data?.edition?.asOf || ''
  const about = params.get('about')==='1'
  return <JobsProvider offices={data?.visible}><div className={'directory-app'+(map ? ' is-map' : '')}>
    <Navigation saved={activeSaved.length} view={view} go={go} about={() => update({about:'1'})}/>
    <main id="workspace" className="dir-main" key={view}>
      {live.stale && <div role="alert" className="dir-alert">
        {data?'Could not refresh. Showing the last successful load.':'Directory connection unavailable.'}
        <button className="dir-plain" onClick={() => void live.refetch()}>Retry</button>
      </div>}
      {book.failed && <p className="dir-alert" role="alert">Browser storage unavailable. Saved offices may disappear after refresh.</p>}
      {(params.get('unlisted') || params.get('unavailable')) && <div role="status" className="dir-alert">
        {params.get('unlisted') ? 'This earlier listing has no current match. Try a name or phone number.' : 'This bookmark could not be checked. Search the directory or try again.'}
        <button className="dir-icon" aria-label="Dismiss" onClick={() => update({unlisted:null,unavailable:null})}><X/></button>
      </div>}
      {!data ? <div className="dir-loading" role="status">{live.isError ? 'Could not load the directory.' : 'Loading offices…'}</div>
        : zipView ? <ZipComparison markets={areas} chosen={chosen} go={toZip} query={query} nearby={expanded} date={date}/>
        : review ? <div className="dir-wrap dir-review">
          <header className="dir-title"><div><h1>Review potential offices</h1><p>Research queue · {shortDate(date)}</p></div>
            <SearchField query={query} review/></header>
          <ReviewList rows={(data.review || []).filter(r => (!zip || zip===r.zip) && (expanded || !near.has(r.zip)))}
            query={query} onOpen={open} zips={data.zips} revision={data.edition!.revision}/>
        </div>
        : <>
          <div className={map ? 'dir-map-toolbar' : 'dir-wrap dir-list-wrap'}>
            {!map && <header className="dir-title">
              <div><h1>{title}</h1>
                <p>{saved ? 'Your job search and notes stay in this browser.' : 'General dentistry across Chicagoland'}</p>
              </div>
              <div className="dir-actions">
                <Link className="dir-daily" href="/?hiring=1" aria-label="Daily Job Checks"><BriefcaseBusiness size={16}/><span>Daily Job Checks</span><span>Jobs</span><ArrowRight size={15}/></Link>
                <button type="button" className="dir-sync" aria-label="Refresh directory" title="Check for new data" disabled={live.isFetching} onClick={() => void live.refetch()}>
                  <RefreshCw className={live.isFetching ? 'animate-spin' : ''}/>{shortDate(date)}
                </button>
                <button type="button" className="dir-button dir-export" disabled={!offices.length}
                  title="Export matching offices with public notes" aria-label="Export CSV"
                  onClick={() => downloadCsv(officeCsv(offices,date,data.plans),'chicago-'+(saved?'saved-':'offices-')+date)}>
                  <Download/><span>Export CSV</span>
                </button>
              </div>
            </header>}
            <div className="dir-tools">
              {map && <h1 className="sr-only">Practice map</h1>}
              <SearchField query={query}/>
              <button type="button" className="dir-button dir-shortcut" onClick={() => show('area')}><MapPin/>{zip || city || 'All areas'}<ChevronDown/></button>
              <button type="button" className="dir-button dir-shortcut" onClick={() => show('fees')}>Insurance &amp; fees <ChevronDown/></button>
              <button type="button" className="dir-button dir-filter" onClick={() => show('team')}>
                <SlidersHorizontal/><span>Filters</span>{!!selected.length && <span className="dir-count">{selected.length}</span>}
              </button>
            </div>
            {((hasFilters && (!query || selected.length || zip || city || (withSaved && !saved) || stage || expanded)) || !!extra) && <div className="dir-chips">
              {expanded && <button className="dir-chip" onClick={() => update({nearby:withSaved?'0':null,location:null,zip:near.has(zip)?null:zip,pin:null})}>Nearby ZIPs <X/></button>}
              {zip && <button className="dir-chip" onClick={() => update({zip:null,pin:null})}>ZIP {zip}<X/></button>}
              {city && <button className="dir-chip" onClick={() => update({city:null,pin:null})}>{city}<X/></button>}
              {withSaved && !saved && <button className="dir-chip" onClick={() => update({saved:null,stage:null})}>Saved <X/></button>}
              {selected.map(({key,id,label}) => <button className="dir-chip" key={id}
                onClick={() => update({...filterParams(groups,toggleChoice(selection,key,id)),pin:null,web:null})}>{label}<X/></button>)}
              {hasFilters && <button className="dir-plain" onClick={() => update({...reset,nearby:null})}>Clear all</button>}
              {!!extra && <button className="dir-plain" onClick={() => update({nearby:'1'})}>Include {number(extra)} nearby {extra===1?'match':'matches'}</button>}
            </div>}
            {!map && <>
              <div className="dir-results-top">
                <div className="dir-total" role="status"><strong>{number(rows.length)} {rows.length===1?'office':'offices'}</strong>
                  <span>{visibleZips} {visibleZips===1?'ZIP':'ZIPs'}</span>
                </div>
                <div className="dir-actions">
                  {saved && <select className="dir-stage" aria-label="Filter job search status" value={stage || ''} onChange={e => update({stage:e.target.value})}>
                    <option value="">All statuses</option>
                    {Object.entries(stages).map(([key,value]) => <option value={key} key={key}>{value}</option>)}
                  </select>}
                  <label className="dir-sort"><ArrowDownUp/><select aria-label="Order results" value={sort} onChange={e => {order(e.target.value as SortBy);flip(false)}}>
                    {Object.entries(sorts).map(([key,label]) => <option value={key} key={key}>{label}</option>)}
                  </select></label>
                </div>
              </div>
              {saved && book.ids.size > activeSaved.length && <p className="dir-alert">{book.ids.size-activeSaved.length} saved entries are absent from this edition.</p>}
              {rows.length ? <OfficeList key={filterKey} rows={rows} book={book} selected={selected} open={open} map={toMap}
                asSaved={saved} sort={sort} reverse={reverse} change={onSort}/> :
                <section className="dir-empty">
                  {saved && !activeSaved.length ? <>
                    <Bookmark/><h2>Your shortlist is empty</h2><p>Use the bookmark on an office to track it here.</p>
                    <a className="dir-button strong" href="/directory">Browse offices</a>
                  </> : <>
                    <Search/><h2>No matching offices</h2>
                    <p>{zip?'No listing matches this selection in '+zip+'.':'Try a different name or area, or remove a filter.'}</p>
                    <button className="dir-button" onClick={() => update({...reset,nearby:null})}>Clear all</button>
                  </>}
                </section>}
            </>}
          </div>
          {map && <PracticeMap practices={offices} allPractices={all} centerLat={41.89} centerLon={-87.88}
            searchKey={filterKey} syncedAt={data.fetchedAt} refreshing={live.isFetching} stale={live.stale} onOpenOffice={open}
            markets={areas} zip={zip || (/^6\d{4}$/.test(query.trim()) ? query.trim() : '')} pin={pin || undefined}
            onZip={seeArea} savedIds={book.ids} onSave={book.toggle}/>}
        </>}
    </main>
    {about && <About data={data} close={() => update({about:null})} review={() => update({...reset,tab:'review',about:null},true)}
      refresh={() => void live.refetch()} refreshing={live.isFetching}/>}
    {filter && data && <FilterPanel start={filter} groups={groups} entries={results} near={near} zips={data.zips}
      initial={{selection,city,zip,nearby:expanded}} close={() => show('')} apply={apply}/>}
    {officeId && data && <OfficeDetail key={officeId} office={office} offices={data.visible} book={book} plans={data.plans || {}}
      market={allMarkets.find(m => m.zip===office?.zip)} close={close} open={open} map={toMap} area={seeArea}/>}
  </div></JobsProvider>
}

export function DirectoryWorkspace() {
  return <Suspense fallback={<div className="dir-loading" role="status">Loading directory…</div>}><Workspace/></Suspense>
}
