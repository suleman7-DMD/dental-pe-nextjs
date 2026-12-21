'use client'

import {useQuery} from '@tanstack/react-query'
import {addressQuery,coordinateSite,loadStreets,partition,pinDisagreement,streetSites} from '@/lib/explore/locate'
import {useEffect, useMemo, useRef, useState} from 'react'
import {ArrowRight, ArrowUpRight, Bookmark, Check, ChevronRight, ListFilter, MapPin, Scale, Search, Star, Trash2, X} from 'lucide-react'
import {income, number} from '@/lib/directory/markets'
import {displayName} from '@/lib/census/display-name'
import {shortDate} from '@/lib/directory/edition'
import {officeSearch} from '@/lib/directory/filters'
import type {LiveOffice} from '@/lib/directory/live-directory'
import {stages} from '@/lib/directory/shortlist'
import {normalize} from '@/lib/directory/contact'
import {defaults, withRule, type Preferences, type Result} from '@/lib/opportunities/recommend'
import {siteKey} from '@/lib/explore/study'
import {rangeText} from '@/lib/explore/footprint'
import {roleFilters} from '@/lib/opportunities/roles'
import {DailyLink} from '../jobs/dashboard'
import {SavedChanges} from '../jobs/saved-changes'
import {JobBadge,useJobs} from '../jobs/feed'
import {titles,statuses} from '@/lib/jobs/facts'
import {hiring,liveStatus} from '@/lib/jobs/public'
import {Panel} from '../directory/panel'
import {StagePicker} from '../directory/office-list'
import {MarketSources} from '../directory/live-summary'
import {useFinder} from './context'
import {ListOffices, qty, whyArea} from './results'
import {driveLabel, OfficeRow} from './office'

export function SearchSheet({exploring=false}:{exploring?:boolean}) {
  const {close, index, open, selectArea, search,focus,journal,book,locate} = useFinder()
  const [query, setQuery] = useState('')
  const [all,expand]=useState(false)
  const [driving]=useState(()=>typeof document!=='undefined'&&!!document.querySelector('.xp[data-lens=drive]'))
  const field = useRef<HTMLInputElement>(null)
  const coordinates=exploring?coordinateSite(query):undefined
  const postal=query.match(/\b(6[01]\d{3})(?:-\d{4})?\s*$/)?.[1]
  const address=exploring&&postal?addressQuery(query,index.byZip.get(postal)?.market.city):undefined
  const shard=address?partition(address.zip):undefined
  const streets=useQuery({
    queryKey:['street-ranges-2025',shard],queryFn:()=>loadStreets(shard!),enabled:shard!=null,
    retry:1,staleTime:Infinity,structuralSharing:false,
  })
  const sites=coordinates?[coordinates]:streetSites(address,streets.data)
  const typed = !!normalize(query)
  const match = officeSearch(query)
  const areas=useMemo(()=>{
    if(!exploring)return search.picks
    const saved=new Set(journal.value.areas)
    return index.regions.filter(r=>!r.market.postal && !!r.market.population).sort((a,b)=>
      Number(saved.has(b.zip))-Number(saved.has(a.zip)) || b.offices.length-a.offices.length || a.name.localeCompare(b.name))
  },[exploring,search.picks,index,journal.value.areas])
  const regions = coordinates||address?[]:typed ? index.regions.filter(r => !r.market.postal &&
    normalize([r.name, r.market.city, r.zip].join(' ')).includes(normalize(query))) : areas
  const term=normalize(query)
  const listed=address?index.rows.filter(r=>{
    if(address.zip!==r.zip||!r.point||!r.office.address)return false
    const key=addressQuery(r.office.address+' '+r.zip)
    return !!key&&key.house===address.house&&key.street===address.street
  }):[]
  const rows = coordinates?[]:address?listed:typed ? index.rows.filter(match).sort((a,b) => Number(!normalize(a.name).startsWith(term)) -
    Number(!normalize(b.name).startsWith(term)) || Number(normalize(b.name)===term)-Number(normalize(a.name)===term) ||
    Number(book.ids.has(b.id))-Number(book.ids.has(a.id)) || a.name.localeCompare(b.name) || a.zip.localeCompare(b.zip)) :
    exploring?index.rows.filter(row=>book.ids.has(row.id)):search.matches.slice(0,5).map(f=>f.row)
  const choose=(id:string)=>exploring&&index.byId.get(id)?.point?focus(id):open(id)
  const limit=all?regions.length:exploring&&!typed?8:typed&&rows.length?5:60
  useEffect(() => {
    const t = requestAnimationFrame(() => field.current?.focus())
    return () => cancelAnimationFrame(t)
  },[])
  return <Panel title="Search" close={close}>
    <div className="of-edit">
      <form role="search" onSubmit={e => {
        e.preventDefault()
        if (regions.length) selectArea(regions[0].zip)
        else if (rows.length) choose(rows[0].id)
        else if (sites.length===1&&!driving) locate(sites[0])
      }}>
        <label className="of-input"><Search size={18}/><input type="search" maxLength={160} ref={field} value={query}
          autoComplete="off" aria-label="Search practices and areas" placeholder={exploring?"Practice, city, street + ZIP, lat, lon":"Practice, city, ZIP, street or phone"} onChange={e=>{setQuery(e.target.value);expand(false)}}/></label>
      </form>
      {exploring?<>
        {!coordinates&&!address&&<p>{driving?'Choose a ZIP for home or a practice for work.':'Choose a practice or area.'} For any other site, enter a street with ZIP or paste latitude, longitude.</p>}
        {address&&streets.isPending&&<p role="status">Checking local street ranges…</p>}
        {address&&streets.isError&&<p role="status">Street estimates unavailable. <button className="of-link" onClick={()=>void streets.refetch()}>Retry</button></p>}
        {address&&streets.data&&!sites.length&&!listed.length&&<p role="status">No matching street range. Check the number, street direction and ZIP, or drop a pin.</p>}
        {sites.length>0&&(!listed.length||driving)&&<>
          <h3>{coordinates?'Coordinate pin':'Estimated street location'}</h3>
          {sites.map((s,i)=><div key={i}>
            <button className="of-result-line" onClick={()=>locate(s,driving?'home':undefined)}>
              <MapPin size={16}/><span><strong>{s.label}{s.zip?' · '+s.zip:''}</strong>
                <small>{driving?'Use as home':'Open area guide'}{s.street?' · '+s.point[1].toFixed(5)+', '+s.point[0].toFixed(5):''}</small></span>
              <ChevronRight size={16}/></button>
            {driving&&<button className="of-link" onClick={()=>locate(s,'work')}>Use as workplace<ArrowRight size={14}/></button>}
          </div>)}
          {address&&<p>Estimated along a 2025 Census street range. A matching number can be vacant or unassigned. Check the map and drag to refine.</p>}
          <p>{driving?'Routing sends pin coordinates to this app. ':''}Street matching runs in your browser.</p>
        </>}
      </>:
        typed&&<p>Searching all {qty(index.rows.length)} in scope. Your recommendations are unchanged.</p>}
      {!!regions.length && <><h3>{typed?'Areas':exploring?journal.value.areas.length?'Saved areas & office clusters':'Areas with the most offices':'Recommended areas'}</h3>
        {regions.slice(0,limit).map(r => <button key={r.zip} className="of-result-line" onClick={() => selectArea(r.zip)}>
          {exploring&&journal.value.areas.includes(r.zip)?<Bookmark size={16} fill="currentColor"/>:<MapPin size={16}/>}
          <span><strong>{r.name} · {r.zip}</strong><small>{qty(r.offices.length)} listed{exploring&&!!r.market.population&&' · '+number(r.market.population)+' residents'}</small></span><ChevronRight size={16}/></button>)}
        {exploring&&regions.length>limit&&<button className="of-link" onClick={()=>expand(true)}>Show all {regions.length} areas</button>}</>}
      {!!rows.length && <><h3>{typed ? qty(rows.length) : exploring?'Saved offices':'First offices to check'}</h3>
        {rows.slice(0,40).map(row => {
          const offset=address?pinDisagreement(row.point??undefined,sites):undefined
          return <button className="of-result-line" key={row.id} onClick={() => choose(row.id)}>
          {book.ids.has(row.id)&&<Bookmark size={16} fill="currentColor" aria-label="Saved office"/>}
          <span><strong>{row.name}</strong><small>{row.office.address} · {row.office.city} {row.zip}</small>
            {offset&&<small>Directory pin and Census street estimate differ by {offset.toFixed(2)} mi. Check the entrance before comparing.</small>}
          </span>
          <ChevronRight size={16}/></button>})}</>}
      {!rows.length && !regions.length &&!address&&!coordinates&& <p>No match. Try a shorter name, a city or a ZIP.</p>}
      {(rows.length>40 || !exploring && regions.length>5) && <p>Showing the first results. Type more to narrow your search.</p>}
      <a className="of-link" href={'/directory'+(typed&&!coordinates&&!address&&!(exploring&&/^\s*\d+\s+\D/.test(query)) ? '?q='+encodeURIComponent(query):'')}>Full directory <ArrowRight size={16}/></a>
    </div>
  </Panel>
}

export function PinSheet({ids}: {ids:string[]}) {
  const {index, search, close,selectArea} = useFinder()
  const entries = [...new Set(ids)].flatMap(id => search.byId.get(id) || [])
  const zips = [...new Set(entries.map(f => f.row.zip))]
  const first = entries[0]?.row.point
  const shared = first && entries.every(f => f.row.point?.[0] === first[0] && f.row.point[1] === first[1])
  return <Panel title={qty(entries.length)+' '+(shared?'at this pin':'near this point')} close={close}>
    <div className="of-edit">
      <p>{shared ? 'Multiple practices can share an address or an estimated pin. Check the suite and entrance.' :
        'These pins are close on the map. Zoom in to separate them.'}</p>
      {zips.slice(0,3).map(zip => <button className="of-link" key={zip} onClick={() => selectArea(zip)}>Explore {index.byZip.get(zip)?.name} · {zip}<ArrowRight size={14}/></button>)}
      <ListOffices rows={entries} showCity/>
    </div>
  </Panel>
}

export function RoleSheet() {
  const {search,prefs,close,apply,preview,screens} = useFinder()
  const [choice,select] = useState('dentist_role')
  const roles = search.matches.filter(f=>f.role)
  const options = [['dentist_role','All'],...roleFilters].map(([id,label])=>({
    id, label, rows:roles.filter(f=>f.row.facts.get(id)?.kind==='documented'),
  }))
  const current = options.find(o=>o.id===choice && o.rows.length) || options[0]
  const canNarrow = !preview && prefs.goal==='job' && current.rows.length>0 && !prefs.rules.some(r=>r.id===current.id && r.mode==='require')
  return <Panel title="Dentist role leads" close={close}>
    <div className="of-edit">
      <DailyLink expanded/>
      <h3>Directory role mentions</h3>
      {prefs.home&&!screens[prefs.home]?.times?<p>{screens[prefs.home]?.error || 'Checking both drives…'}</p>:<>
      <p>One entry per office in your results. The source may still be online after hiring ends. Confirm the opening and location.</p>
      <div className="of-choices" aria-label="Role or schedule" role="group">
        {options.filter(o=>o.rows.length).map(o=><button key={o.id} onClick={()=>select(o.id)}
          aria-pressed={current.id===o.id}>{o.label} · {number(o.rows.length)}</button>)}
      </div>
      {canNarrow ? <button className="of-link" onClick={()=>apply(withRule(prefs,current.id,{mode:'require',leads:false}))}>
        {current.id==='dentist_role' ? 'Require a dentist role mention' : 'Make this a must-have'} <ArrowRight size={16}/>
      </button> : null}
      {!roles.length ? <p>No office-specific dentist role leads in your current results.</p> :
        <div className="of-office-group of-list">{current.rows.map(f=>
          <OfficeRow key={f.row.id} fit={f} primary showCity showRole/>)}</div>}
      </>}
    </div>
  </Panel>
}

export function OfficeSheet() {
  const {search,close,prefs,screens} = useFinder()
  const [query, update] = useState('')
  const test = officeSearch(query)
  const rows = search.matches.filter(f => test(f.row))
  return <Panel title="Offices to investigate" close={close}>
    <div className="of-edit">
      <label className="of-input"><Search size={17}/><input type="search" aria-label="Search matching offices" value={query}
        onChange={e => update(e.target.value)} placeholder="Name, city or ZIP"/></label>
      <p>{prefs.home && !screens[prefs.home]?.times ? 'Checking drives…' :
        qty(rows.length)+' with your preferences. Includes areas with limited market evidence.'}</p>
      <ListOffices key={query} rows={rows} showCity/>
    </div>
  </Panel>
}

function SaveSearch() {
  const {journal:{value, store}, prefs:p, index,notify} = useFinder()
  const [name,setName] = useState('')
  const title = [p.goal === 'job' ? 'Jobs' : 'Ownership',...p.rules.map(r => index.byOption.get(r.id)?.label),
    p.home && p.home+' · '+p.morning+'/'+p.evening+' min'].filter(Boolean).join(' · ').slice(0,80)
  const label = name.trim() || title
  const duplicate = value.searches.some(s => s.name === label)
  return <form className="of-search-name" onSubmit={e => {
    e.preventDefault()
    if (duplicate) return
    store({searches:[{name:label,preferences:p},...value.searches]})
    setName('');notify('Search saved in this browser')
  }}>
    <label className="of-input"><input maxLength={80} aria-label="Search name" value={name} onChange={e => setName(e.target.value)}
      placeholder={title}/></label><button type="submit" className="of-secondary" disabled={duplicate}><Bookmark size={16}/>Save search</button>
    {duplicate && <small>Give this search a different name to keep both.</small>}
  </form>
}

export function SavedSheet({offices}: {offices:LiveOffice[]}) {
  const {journal:{value,store},index,close,book,open,saveArea,selectArea,apply,show,notebook,revisit} = useFinder()
  const {byId,now,stale,ready}=useJobs()
  const [stage,setStage] = useState('')
  const saved = useMemo(() => new Map(offices.map(o => [o.location_id,o])), [offices])
  const ids = [...book.ids].reverse().filter(id => !stage || (book.stages[id] || 'interested') === stage)
  const visit = (p:Preferences) => apply(p)
  const last = saved.get(value.recent)
  return <Panel title="Saved" close={close}>
    <div className="of-edit of-saved">
      <p>Saved in this browser only. Clearing site data removes your list, notes and searches.</p>
      <SavedChanges/>
      {notebook.watches.length>0&&<><h3>Watched locations · {notebook.watches.length}</h3>
        {notebook.watches.map(w=><div className="of-saved-line" key={siteKey(w)}>
          <button className="of-result-line" onClick={()=>revisit(w)}><MapPin size={16}/>
            <span><strong>{w.title} · {rangeText(w.range)}</strong>
              <small>{w.note?w.note.slice(0,105):'Reopen analysis · '+w.savedAt}</small></span><ChevronRight size={16}/></button>
        </div>)}
      </>}
      {last && <button className="of-insight of-resume" onClick={() => open(value.recent,value.recentJob)}>
        <span>Last viewed<strong>{displayName(last)}</strong></span><ArrowRight size={17}/></button>}
      {value.prefs.goal==='job' && !!(index.handled.size || value.prefs.newOnly) &&
        <button className="of-secondary" onClick={()=>apply({...value.prefs,newOnly:!value.prefs.newOnly})}>
          {value.prefs.newOnly?'Include earlier contacts':'Find new contacts · Skip '+number(index.handled.size)+' contacted or closed'} <ArrowRight size={15}/></button>}
      <div className="of-inline"><h3>Offices · {book.ids.size}</h3>
        {!!book.ids.size && <select className="dir-stage" aria-label="Show saved stage" value={stage} onChange={e => setStage(e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(stages).map(([id,s]) => <option value={id} key={id}>{s}</option>)}
        </select>}</div>
      {!book.ids.size && <p>Save a practice to keep notes and track outreach here.</p>}
      {ids.map(id => {
        const office = saved.get(id)
        return <div className="of-saved-row" key={id}>
          {office ? <>
            <button className="of-result-line" onClick={() => open(id)}><span>
              <strong>{displayName(office)}</strong><small>{office.address} · {office.city}</small>
              {!book.jobs[id] && <JobBadge id={id}/>}</span><ChevronRight size={16}/></button>
            {book.jobs[id]?.ids.map(job=>{
              const pair=byId.get(job)
              if(!pair || pair.listing.ad.office!==id) return <small className="jc-saved-ad" key={job}>
                {ready?'Saved ad unavailable. Your bookmark is preserved.':'Checking saved ad…'}</small>
              const ad=pair.listing.ad
              const past=stale||!hiring(pair.listing,now)
              return <button key={job} data-key={job} className="jc-saved-ad" onClick={()=>open(id,job)}>
                <span><strong>{titles[ad.title]}{ad.requisition && ' · '+ad.requisition}</strong>
                  <small>{past && liveStatus(ad.status)?'Last known ad':statuses[ad.status]}
                  {ad.timing==='class2027'?' · Class of 2027':ad.newGrads==='yes'?' · New grads welcome':''}</small></span>
                <ChevronRight size={15}/>
              </button>
            })}
            <StagePicker book={book} id={id}/>
            <button className="of-link" onClick={() => open(id)}>Notes &amp; contact</button>
          </> : <p>Office missing from this edition. Your bookmark is preserved.</p>}
        </div>
      })}
      {!!book.ids.size && !ids.length && <p>No saved offices with this status.</p>}
      <div className="of-inline"><h3>Areas · {value.areas.length}</h3>
        <button className="of-link" onClick={() => show('compare')}><Scale size={15}/>Compare</button></div>
      {!value.areas.length && <p>Use “Save area” on any starting point to compare it later.</p>}
      {value.areas.map(zip => <div className="of-saved-line" key={zip}>
        <button className="of-result-line" onClick={() => selectArea(zip)}><Star size={16}/>
          <span>{index.byZip.get(zip)?.name || 'Area'} · {zip}</span><ChevronRight size={16}/></button>
        <button className="dir-icon" aria-label={'Unsave area '+zip} onClick={() => saveArea(zip)}><X/></button>
      </div>)}
      <h3>Searches · {value.searches.length}</h3>
      <p>Your latest preferences are remembered automatically. Save a copy to switch between searches.</p>
      <SaveSearch/>
      {value.searches.map((s,i) => <div className="of-saved-line" key={s.name}>
        <button className="of-result-line" onClick={() => visit(s.preferences)}>
          <span><strong>{s.name}</strong><small>Load these preferences</small></span><ChevronRight size={16}/></button>
        <button className="dir-icon" aria-label={'Delete search '+s.name} onClick={() => store({searches:value.searches.filter((_,j) => i!==j)})}><Trash2/></button>
      </div>)}
    </div>
  </Panel>
}

function Comparison({r}: {r:Result}) {
  const {prefs,selectArea,journal,saveArea,open,board} = useFinder()
  const saved = journal.value.areas.includes(r.zip)
  const first = r.matches[0]?.row
  return <details className="of-comparison">
    <summary><strong>{r.name} · {r.zip}</strong><ChevronRight size={17}/></summary>
    {first && <button className="of-result-line" onClick={()=>open(first.id,prefs.goal==='job'?board.results.offices.get(first.id)?.[0]?.ad.id:undefined)}>{first.name}<ChevronRight size={16}/></button>}
    <div className="of-stat-list">
      <div><span>Matching / all offices</span><b>{r.matches.length} / {r.offices.length}</b></div>
      {prefs.goal==='job' && board.featured && <div><span>Matches with checked ads</span><b>{r.matches.filter(f=>board.results.offices.has(f.row.id)).length}</b></div>}
      <div><span>Dentist roles mentioned</span><b>{r.roles}</b></div>
      <div><span>Careers links</span><b>{r.careers}</b></div>
      {!!prefs.home && <div><span>First office</span><b>{driveLabel(r.matches[0]?.drive)}</b></div>}
      <div><span>Residents per office</span><b>{number(r.market.residents)}</b></div>
      <div><span>Within 4 miles</span><b>{number(r.radius?.ratio)}</b></div>
      <div><span>Median household income</span><b>{income(r.market)}</b></div>
    </div>
    {r.gap && <p>{r.gap}</p>}
    <div className="of-inline">
      <button className="of-link" onClick={() => selectArea(r.zip)}>Explore {r.zip}<ArrowRight size={15}/></button>
      <button className="of-link" onClick={() => saveArea(r.zip)}>{saved ? <Check size={15}/> : <Star size={15}/>}{saved?'Area saved':'Save area'}</button>
    </div>
  </details>
}

export function CompareSheet({zip}: {zip:string}) {
  const {index,search,journal,close,prefs,selectArea,board} = useFinder()
  const [codes,choose] = useState(() => [...new Set([zip, ...journal.value.areas, ...search.picks.map(r=>r.zip)].filter(z => index.byZip.has(z)))].slice(0,3))
  const [query,set] = useState('')
  const options = index.regions.filter(r => !r.market.postal && !codes.includes(r.zip) &&
    normalize([r.name,r.zip,r.market.city].join(' ')).includes(normalize(query)))
  const results = codes.flatMap(z => search.byZip.get(z) || [])
  const job = prefs.goal==='job'
  const first = search.ranked.find(r=>codes.includes(r.zip))
  const byCount = [...results].sort((a,b) => b.matches.length - a.matches.length)
  const bySupply = results.filter(r => r.supplyFloor).sort((a,b) => b.supplyFloor! - a.supplyFloor!)
  const trade = first && byCount[0].matches.length - first.matches.length
  const more = trade ? byCount[0].name+' has '+qty(trade,'more matching office','more matching offices')+'.' : ''
  return <Panel title="Compare areas" close={close}>
    <div className="of-edit">
      {results.length>0 && (first ? <div className="of-insight">
        <strong>First choice · {first.name}</strong><br/>{whyArea(first,prefs,search)}
        {more && <small>{more}</small>}
        {!job && bySupply.length>1 && bySupply[0]!==first && <small>{bySupply[0].name} has lower listed supply after checking nearby offices.</small>}
      </div> : <p className="of-insight">{job?'No matches in these areas.':'No area here has both a match and enough evidence for a supply comparison.'}</p>)}
      {!!results.length && <table className="of-table" aria-label="Area comparison">
        <thead><tr><th>Area</th><th>Matches</th><th>{job?'Role leads':'People / office'}</th>
          <th>{job?board.featured?'With ads':'Careers links':'Within 4 mi'}</th><th aria-label="Remove"/></tr></thead>
        <tbody>{results.map(r=><tr key={r.zip} data-top={r===first}>
          <th scope="row"><button onClick={()=>selectArea(r.zip)}>{r.name}<small>{r.zip}</small></button></th>
          <td>{number(r.matches.length)}</td>
          <td>{job?r.roles:number(r.market.residents)}</td>
          <td>{job?board.featured?r.matches.filter(f=>board.results.offices.has(f.row.id)).length:r.careers:number(r.radius?.ratio)}</td>
          <td><button aria-label={'Remove '+r.zip} onClick={()=>choose(codes.filter(c=>c!==r.zip))}><X size={15}/></button></td>
        </tr>)}</tbody>
      </table>}
      <label className="of-input"><Search size={16}/><input type="search" aria-label="Add area" value={query} placeholder="Add an area or ZIP" onChange={e=>set(e.target.value)}/></label>
      {!!query && <div className="of-suggestions">{options.slice(0,8).map(r => <button key={r.zip} onClick={() => {choose([...codes,r.zip]);set('')}}>
        {r.name} · {r.zip}</button>)}{!options.length && <p>No other area matches that search.</p>}</div>}
      {!!results.length && <h3>First office &amp; market details</h3>}
      {results.map(r => <Comparison key={r.zip} r={r}/>)}
      <p>Dentist roles count offices with a role mention. Confirm openings. Supply uses all listed offices. A dash means the comparison is unavailable. Local demand is unknown.</p>
    </div>
  </Panel>
}

export function MethodSheet() {
  const {prefs:p, index, search, close, date} = useFinder()
  const role = index.counts.get('dentist_role')?.documented ?? 0
  const career = index.counts.get('jobs')?.documented ?? 0
  return <Panel title="Why these areas?" close={close}><div className="dir-prose">
    <h3>{p.goal === 'job' ? 'Start with a place to ask' : 'Look for lower listed supply'}</h3>
    {p.goal === 'job' ? <>
      <p>Of {qty(index.rows.length)} in scope, {number(role)} mention a dentist role and {number(career)} link to careers. A role can close. A careers page can cover other locations or occupations.</p>
      <p>With equal fit, we first favor areas with more offices that have a recently checked ad matching your job filters. Each office counts once. Ties use your ad sort. This extra signal pauses for overdue or interrupted checks. Directory options remain visible when an ad is missing.</p>
      <p>Next come office-specific dentist roles, general role leads, the number of best matches when you set preferences, offices with a role or careers link, matching offices and team rosters. Several branches can share an employer.</p>
      <p>Titles, schedules and experience come from the same office-specific role note. We favor statements with a schedule. Dates marked “Checked” describe the evidence review. Read the original source for posting dates and terms.</p>
      <p>Within an area, we prioritize matching ads, then dentist mentions and flag uncertain work addresses. A roster may include visiting specialists.</p>
    </> : <>
      <p>We look for many residents per listed general office in two places, the ZIP and a 4-mile circle near its population center. We subtract the population margin and allow one extra office in each, then rank by the lower of those two ratios. The cards show unadjusted ratios.</p>
      <p>A circle is straight-line context. ACS tract populations are distributed using 2020 block population shares. Allocation can miss later development. Both counts use all offices in scope. An unmapped listing still counts in its ZIP.</p>
      <p>{number(search.excludedAreas)} matching areas set aside. We require 5 listed offices, 3 backed by an office website or review, 5,000 residents and 10 surrounding offices. Population margins must be ≤20% and the study must cover ≥95% of residents within 4 miles.</p>
      <p>The typical 4-mile ratio is the median across all comparable ZIPs in scope, before personal filters. Neighboring circles can overlap. We highlight offices with transitions, openings or moves, then capacity and billing evidence. No sale or profitability is implied.</p>
    </>}
    <h3>How your choices count</h3>
    <p>Every must-have applies. Avoid excludes known matches and keeps unknowns. Where you have positive preferences, we show offices with at least one match. The most preferences met wins, then the most direct evidence. You decide whether to include related leads.</p>
    <p>We take the best office fit in each ZIP first. If you favor shorter drives, we then prioritize the first office’s round trip in 10-minute bands. Within a fit level, we try to show three different areas at least six miles apart before filling nearby gaps.</p>
    <p>Morning and return take separate paths on a static Illinois street graph. The model accounts for speed assumptions, turns, lights and optional toll avoidance. Always allow for traffic and time getting from the road to the office.</p>
    <h3>Geography and evidence</h3>
    <p>Office directory · {shortDate(date)}. Only current public profiles are used. One dot per mapped office. A ZIP can span several neighborhoods. Chicago labels come from <a href="https://data.cityofchicago.org/d/igwz-8jzy" target="_blank" rel="noreferrer">city community areas</a> with a large share of that ZIP’s 2020 residents. Density uses <a href="https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/gaz-record-layouts/gaz24-record-layouts.html" target="_blank" rel="noreferrer">Census land area</a>.</p>
    <p>For “More rural” we estimate the share of people outside <a href="https://www.census.gov/geographies/mapping-files/2020/geo/carto-boundary-file.html" target="_blank" rel="noreferrer">2020 Census urban areas</a> from populated block points. These simplified maps can miss edges. A ZIP can contain both town and countryside.</p>
    <MarketSources/>
  </div></Panel>
}

export function MenuSheet({exploring=false}:{exploring?:boolean}) {
  const {close,show,apply,jobView} = useFinder()
  return <Panel title="More tools" small close={close}><div className="of-edit of-menu">
    {exploring?<button onClick={()=>jobView(true)}>Daily Job Checks <ChevronRight/></button>:<>
    <button onClick={() => show('quick')}>Quick searches <ListFilter/></button>
    <button onClick={() => show('list')}>All matching offices <ChevronRight/></button>
    <button onClick={() => show('compare')}>Compare areas <Scale/></button>
    <button onClick={() => show('method')}>How recommendations work <ChevronRight/></button>
    </>}
    <button onClick={() => show('about')}>About the directory &amp; sources <ChevronRight/></button>
    <h3>Research tools</h3>
    <a href="/directory">Full directory &amp; CSV <ArrowUpRight/></a>
    <a href="/directory?tab=map">Map layers &amp; drive areas <ArrowUpRight/></a>
    <a href="/zips">Compare ZIP data <ArrowUpRight/></a>
    <a href="/directory?tab=saved">Saved office table <ArrowUpRight/></a>
    {!exploring&&<><button onClick={() => apply(defaults)}>Reset recommendations <ArrowRight/></button>
    <p>Your saved offices, areas, notes and named searches are preserved.</p></>}
  </div></Panel>
}
