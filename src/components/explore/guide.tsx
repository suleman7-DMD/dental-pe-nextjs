'use client'

import {useMemo,useState} from 'react'
import {ArrowLeft,ArrowUpRight,Bookmark,CarFront,ChartNoAxesColumn,Check,ChevronDown,ChevronRight,ChevronUp,Crosshair,Expand,Globe,MapPin,Phone,Pin,PinOff,Scale,Search,X} from 'lucide-react'
import {contactPhone,safeWebsite} from '@/lib/directory/contact'
import {estimated} from '@/lib/directory/edition'
import {advertised,schedules,titles} from '@/lib/jobs/facts'
import {income,number} from '@/lib/directory/markets'
import {documented,type AdMap,type Dot,type Inventory,type Lens,type Reference,type Shade,type Traits} from '@/lib/explore/model'
import {benchmarks,compareText,equity,message,neighborhood,qty as amount,shortName,suggestedOffices,type AreaSignal} from '@/lib/explore/insights'
import {people,type Context} from '@/lib/explore/geography'
import type {Region} from '@/lib/opportunities/recommend'
import {center,distanceMiles} from '@/lib/opportunities/geography'
import {useFinder} from '../opportunities/context'
import type {Measurement} from '@/lib/explore/study'
import {scheduleFor} from '@/lib/explore/access'
import type {AddressGroup,Addresses} from '@/lib/explore/local-labels'
import type {RouteCheck} from '@/lib/explore/road-check'
import {both,inRange} from '@/lib/explore/reach'
import {adDate,trainees} from '@/lib/explore/assessment'
import {StudyHere} from './site-guide'
import {Bands,Color} from './key'

const percentage=(n?:number)=>n==null || !Number.isFinite(n)?'—':n.toFixed(1)+'%'
const tabs={market:'Market',nearby:'4 miles',people:'People',offices:'Offices'}
export type GuideTab=keyof typeof tabs
const measures:[keyof Context,string][]=[
  ['under18','Under 18'],['over65','Age 65+'],['highIncome','$100k+ households'],['owners','Owner-occupied'],
  ['bachelors','Bachelor’s+ · 25+'],['newHomes','Homes built since 2020'],
]
function Meter({value,base,label,max}:{value?:number;base?:number;label:string;max:number}) {
  return <div className="xp-ratio-row" title={base?'Typical · '+number(base)+' residents per office':undefined}>
    <span>{label}</span>
    <div className="xp-ratio-bar" aria-hidden="true">
      {!!value&&<i data-high={!!base&&value>base} style={{width:100*value/max+'%'}}/>}
      {!!base&&<em style={{left:100*base/max+'%'}}/>}
    </div>
    <strong>{number(value)}</strong>
  </div>
}
function Ratios({r,refData}:{r:Region;refData:Reference}) {
  const max=Math.max(1,r.market.residents||0,r.radius?.ratio||0,1.45*(refData.residents||0),1.45*(refData.reach||0))
  return <div className="xp-ratios">
    <div className="xp-subhead"><b>Residents per office</b><small><i/>Typical</small></div>
    <Meter value={r.market.residents} base={refData.residents} label="This ZIP" max={max}/>
    <Meter value={r.radius?.ratio} base={refData.reach} label="4 miles" max={max}/>
  </div>
}
function Comparison({area,other,stop,choose,ads,jobNote}:{
  area:Region;other:Region;stop:()=>void;choose:(r:Region)=>void;ads:AdMap;jobNote:string
}) {
  const {index}=useFinder()
  const source=useMemo(()=>center(other.zip),[other.zip])
  const options=useMemo(()=>index.regions.filter(r=>!r.market.postal&&r.zip!==other.zip).sort((a,b)=>a.name.localeCompare(b.name)),[index,other])
  const nearby=useMemo(()=>source?options.flatMap(r=>{
    const point=center(r.zip)
    return point?[{area:r,miles:distanceMiles(point,source)}]:[]
  }).sort((a,b)=>a.miles-b.miles).slice(0,4):[],[options,source])
  const same=area.zip===other.zip
  const tab=(r:Region)=>[number(r.market.offices),number(r.market.population),number(r.market.residents),number(r.radius?.ratio),income(r.market),number(r.density),percentage(people[r.zip]?.under18),percentage(people[r.zip]?.over65),
    jobNote?'—':number(r.offices.filter(d=>d.point&&ads.has(d.id)).length),number(r.offices.filter(d=>d.point&&equity(d)).length)]
  const a=tab(area),b=tab(other)
  return <>
    <div className="xp-vs">
      <span>{same?'Choose a second area':area.zip+' vs '+other.zip}</span>
      <button className="xp-link" onClick={stop}><X size={13}/>End comparison</button>
    </div>
    <label className="xp-select"><Scale size={15}/><select value={area.zip} aria-label="Compare against" onChange={e=>choose(index.byZip.get(e.target.value)!)}>
      <option value={other.zip} disabled>Choose a city or ZIP</option>
      {options.map(r=>
        <option key={r.zip} value={r.zip}>{r.name} · {r.zip}</option>)}
    </select><ChevronDown size={14}/></label>
    <p className="xp-invite">{compareText(area,other)}</p>
    {same?<div className="xp-bin-list xp-pair-list">
      {nearby.map(({area:r,miles})=><button className="xp-bin" key={r.zip} onClick={()=>choose(r)}>
        <span>{shortName(r)} · {r.zip}</span><b>{miles.toFixed(1)} mi</b><ChevronRight size={14}/>
      </button>)}
    </div>:<table className="xp-data-table xp-pair-table"><thead><tr><th>Metric</th><th>{area.zip}</th><th>{other.zip}</th></tr></thead>
      <tbody>{['Offices','Residents','Per office · ZIP','Per office · 4 mi','HH income','People / mi²','Under 18','Age 65+','Offices with ads','Buy-in mentions'].map((key,i)=>
        <tr key={key}><td>{key}</td><td>{a[i]}</td><td>{b[i]}</td></tr>
      )}</tbody></table>}
    {!same&&jobNote&&<p className="xp-caption">{jobNote}</p>}
  </>
}
function People({r,shade,change,other}:{r:Region;shade:Shade;change:(s:Shade)=>void;other:ReturnType<typeof benchmarks>}) {
  const context=people[r.zip]
  if(!context||r.market.postal)return <p className="xp-info">No comparable residential area here.</p>
  return <>
    <p className="xp-caption">Around {number(context?.households)} households · {number(r.density)} residents per mi²</p>
    <table className="xp-data-table"><thead><tr><th>Share</th><th>{r.zip}</th><th>Typical</th></tr></thead>
      <tbody>{measures.map(([k,label])=>
        <tr key={k}><td><button aria-pressed={shade===k} onClick={()=>change(k as Shade)}>
          {label}<ArrowUpRight size={12}/></button></td>
          <td>{percentage(context?.[k])}</td><td>{percentage(other[k])}</td></tr>
      )}</tbody>
    </table>
    <p className="xp-caption">Tap a row to shade the map. Shares are modeled from 2020–24 Census tracts and block locations.</p>
  </>
}
function PracticeSummary({signal:s,inventory,lens,jobNote,offices}:{signal:AreaSignal;inventory:Inventory;lens:Lens;jobNote:string;offices:(k?:string)=>void}) {
  const {local}=s
  return <>
    <div className="xp-mix"><Bands bins={inventory.bins} total={local.mapped} counts={local.counts}/></div>
    <div className="xp-bin-list">
      {inventory.bins.map(b=>{
        const n=local.counts.get(b.id)||0
        return n?<button className="xp-bin" key={b.id} onClick={()=>offices(b.id)}><Color bin={b}/><span>{b.label}</span><b>{n}</b><ChevronRight size={13}/></button>:null
      })}
    </div>
    <p className="xp-info">{message(s,lens,inventory,jobNote)}</p>
    <p className="xp-caption">{amount(s.careers,'careers page')} · {s.mentors} mention mentorship · {s.owners} private or owner statements</p>
  </>
}

export function AreaGuide({analyze,inventory,signal,bench,lens,locked,lock,compact,toggle,other,compare,chooseArea,zoom,offices,next,jobNote,shade,shadeBy,close,tab,setTab,ads,list}:{
  analyze?:()=>void
  inventory:Inventory;signal:AreaSignal;bench:Reference;lens:Lens;locked:boolean;lock:(value:boolean)=>void
  compact:boolean;toggle:()=>void;other?:Region;compare:(zip:string)=>void;chooseArea:(r:Region)=>void;zoom:()=>void;offices:(k?:string)=>void;next?:()=>void;jobNote:string
  shade:Shade;shadeBy:(s:Shade)=>void;close:()=>void
  tab:GuideTab;setTab:(v:GuideTab)=>void;ads:AdMap;list:(dots:Dot[])=>void
}) {
  const {index,saveArea,journal}=useFinder()
  const typical=useMemo(()=>benchmarks(index),[index])
  const {local,read}=signal
  const r=local.region,m=r.market
  const saved=journal.value.areas.includes(r.zip)
  const activeTab=!locked?'market':tab
  const around=useMemo(()=>activeTab==='nearby'?neighborhood(r,inventory,ads):undefined,[r,inventory,ads,activeTab])
  const tip=message(signal,lens,inventory,jobNote)
  const checked=r.offices.flatMap(o=>ads.get(o.id)??[])
  const undated=checked.filter(a=>!a.listing.ad.posted)
  const suggested=suggestedOffices(signal,lens,inventory,ads)
  return <section className="xp-guide xp-area xp-glass" aria-label="Area guide" data-compact={compact} data-pinned={locked} data-zip={r.zip}>
    <div className="xp-head">
      <button className="xp-heading" aria-expanded={!compact} aria-label="Area guide" onClick={toggle}>
        <span className="xp-kicker"><MapPin size={14}/>{compact?shortName(r):'Area guide'}<span>{r.zip}</span></span>
        {compact?<ChevronUp size={15}/>:<ChevronDown size={15}/>}
      </button>
      <button className="xp-pin" aria-pressed={locked} onClick={()=>lock(!locked)} title={locked?'Follow cursor':'Hold this ZIP'}>
        {locked?<><PinOff size={13}/>Unpin</>:<><Pin size={13}/>Pin area</>}
      </button>
      <button className="xp-icon" aria-label="Close area guide" onClick={close}><X size={16}/></button>
    </div>
    {compact?<button className="xp-summary" onClick={toggle}><b>{amount(m.offices,'office')}</b>
      <span>{number(m.residents)} per office</span><span>{income(m)}</span></button>:
      <div className="xp-guide-body" key={r.zip}>
        <div className="xp-name"><h2>{r.name}</h2>
          {!other&&!m.postal&&<button className="xp-link xp-compare" onClick={()=>compare(r.zip)}><Scale size={14}/>Compare</button>}
          <button className="xp-icon" aria-label={(saved?'Unsave ':'Save ')+r.zip} title={saved?'Remove saved area':'Save area'} aria-pressed={saved}
            onClick={()=>saveArea(r.zip)}><Bookmark size={16} fill={saved?'currentColor':'none'}/></button>
          <button className="xp-icon" aria-label={'Zoom to '+r.zip} title="Zoom to area" onClick={zoom}><Expand size={15}/></button>
        </div>
        {other?<Comparison area={r} other={other} stop={()=>compare('')} choose={chooseArea} ads={ads} jobNote={jobNote}/>:<>
          {around?<div className="xp-stats">
            <button aria-label="List offices within four miles" onClick={()=>list(around.dots)}><strong>{number(around.dots.length)}</strong><span>Offices · 4 mi<ChevronRight size={11}/></span></button>
            <div><strong>{number(r.radius!.population)}</strong><span>Residents</span></div>
            <div><strong>{number(r.radius!.ratio)}</strong><span>Per office</span></div>
          </div>:<div className="xp-stats">
            <button aria-label="List mapped offices in this ZIP" disabled={!local.mapped} onClick={()=>offices()}><strong>{number(m.offices)}</strong><span>Offices<ChevronRight size={11}/></span></button>
            <div><strong>{number(m.population)}</strong><span>Residents</span></div>
            <div title="Median household income"><strong>{income(m)}</strong><span>HH income</span></div>
          </div>}
          <div className="xp-tabs" role="group" aria-label="Area details">
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map(k=>
              <button key={k} aria-pressed={activeTab===k} onClick={()=>setTab(k)}>{tabs[k]}</button>
            )}
          </div>
          {analyze&&['market','nearby'].includes(activeTab)&&<StudyHere click={analyze}/>}
          {activeTab==='market'?<>
            <Ratios r={r} refData={bench}/>
            <div className="xp-read">
              <h3><ChartNoAxesColumn size={16}/>{read.headline}</h3>
              <p>{read.why}</p>{tip!==read.why&&<p>{tip}</p>}
              {checked.length===1?<p className="xp-source-line">{adDate(checked[0].listing)}</p>:
                !!undated.length&&<p className="xp-source-line">Posting date unknown for {undated.length} of {checked.length} checked ads.</p>}
              {suggested.length>0&&<button className="xp-link" onClick={()=>list(suggested)}>
                {suggested.length===1?'View this office':'View '+amount(suggested.length,'matching office')}<ChevronRight size={14}/>
              </button>}
            </div>
          </>:activeTab==='nearby'?around?<>
            <Ratios r={r} refData={bench}/>
            <p className="xp-info">The circle centers on the population of {r.zip}. {around.other?
              number(around.other)+' of '+around.dots.length+' offices are in '+amount(around.zips,'other ZIP')+'.':
              'All offices inside it have the same ZIP.'}</p>
            <div className="xp-bin-list xp-nearby">
              {(inventory.chosen||inventory.filtered)&&<button className="xp-bin" disabled={!around.matches.length} onClick={()=>list(around.matches)}>Matching offices<b>{around.matches.length}</b><ChevronRight size={14}/></button>}
              {jobNote?<p className="xp-caption">{jobNote}</p>:<button className="xp-bin" disabled={!around.jobs.length} onClick={()=>list(around.jobs)}>Offices with checked ads<b>{around.jobs.length}</b><ChevronRight size={14}/></button>}
              <button className="xp-bin" disabled={!around.paths.length} onClick={()=>list(around.paths)}>Buy-in mentions<b>{around.paths.length}</b><ChevronRight size={14}/></button>
            </div>
          </>:<p className="xp-info">{r.gap||'No comparable four-mile area here.'} Counts above refer to the ZIP.</p>:
          activeTab==='people'?<People r={r} shade={shade} change={shadeBy} other={typical}/>:
            <PracticeSummary signal={signal} inventory={inventory} lens={lens} jobNote={jobNote} offices={offices}/>}
        </>}
        {(!other||r.zip!==other.zip)&&<div className="xp-actions">
          {around&&!other?<button className="xp-primary" onClick={()=>list(around.dots)}>See {amount(around.dots.length,'office')}<ChevronRight size={15}/></button>:
            <button className="xp-primary" disabled={!local.mapped} onClick={()=>offices()}>See {amount(local.mapped,'office')}<ChevronRight size={15}/></button>}
          {!other&&next&&<button className="xp-alt" onClick={next}>Next area<ChevronRight size={13}/></button>}
        </div>}
        <div className="xp-foot-links">
          <details className="xp-method" onToggle={e=>{if(e.currentTarget.open)lock(true)}}>
            <summary>Data details</summary>
            <p>Median household income {income(m)}{m.incomeMargin!=null&&' ± $'+number(m.incomeMargin)}. Population {number(m.population)}{m.populationMargin!=null&&' ± '+number(m.populationMargin)}. {number(r.density)} residents per square mile.</p>
            <p>Typical ZIP · {number(bench.offices)} offices, {number(bench.population)} residents and {income({income:bench.income})} median income. Medians in comparable areas are {number(bench.residents)} residents per office by ZIP and {number(bench.reach)} within four miles.</p>
            {r.radius&&<p>Within four miles of the population center, {number(r.radius.supply)} mapped offices and about {number(r.radius.population)} residents. Directory coverage spans {Math.round(r.radius.coverage*100)}% of that population.</p>}
            <p>2020–24 Census ACS estimates, 90% margins. One office can have several dentists. Resident ratios exclude visitors and commuting patients.</p>
            {!!m.reviews&&<p>{amount(m.reviews,'unresolved record')} excluded from office counts.</p>}
          </details>
        </div>
      </div>}
  </section>
}

function streetTime(check:RouteCheck,id:string) {
  const pair=check.routes.get(id)
  if(!pair)return 'No road link'
  const minute=(v:number|null)=>v==null?'Over 20 min or no route':Math.ceil(v/60)+' min'
  return pair[0]===0&&pair[1]===0?'Same road junction':minute(pair[1])+' to pin · '+minute(pair[0])+' from pin'
}

export function OfficeGuide({check,addresses,related,cluster,analyze,measurement,dots,chosen,choose,back,drive,zoom,ads,lens,traits,site,showSite,fromBrief,returnTo}:{
  check?:RouteCheck;addresses:Addresses;related?:AddressGroup;cluster?:(g:AddressGroup)=>void
  analyze?:(d:Dot)=>void;measurement?:Measurement
  dots:Dot[];chosen?:Dot;choose:(id:string)=>void;back:()=>void;drive:(dot:Dot)=>void;zoom:(dot:Dot)=>void;ads:AdMap;lens:Lens;traits:Traits
  site?:{domain:string;offices:Dot[]};showSite:(dots:Dot[])=>void
  fromBrief?:boolean;returnTo?:()=>void
}) {
  const {book,open,index,planner}=useFinder()
  const [q,search]=useState('')
  const [limit,show]=useState(60)
  const query=q.trim().toLowerCase()
  const found=query?dots.filter(({row})=>[row.name,row.office.address,row.office.city,row.zip].join(' ').toLowerCase().includes(query)):dots
  const row=chosen?.row
  const building=row&&addresses.together.get(row.id),street=row&&addresses.along.get(row.id)
  const route=row&&planner.travel?.times.get(row.id)
  const hours=chosen&&scheduleFor(chosen)
  const phone=contactPhone(row?.office.phone)
  const website=safeWebsite(row?.office.website)
  const saved=row && book.ids.has(row.id)
  const facts=row && [...row.facts].filter(([id,f])=>f.kind==='documented' && !!index.byOption.has(id))
  const path=row?.facts.get('partnership_path')
  const mentor=row?.facts.get('mentorship')
  const listings=row && ads.get(row.id)
  const ad=listings?.find(p=>chosen?.bin.id==='confirmed'?p.listing.ad.status==='confirmed_open':
    chosen?.bin.id==='class'?p.listing.ad.timing==='class2027':chosen?.bin.id==='grad'?p.listing.ad.newGrads==='yes':false)??listings?.[0]
  const offer=ad?.listing.ad
  const terms=offer&&[schedules[offer.schedule],offer.compensation?.advertised&&advertised(offer.compensation.advertised),
    offer.newGrads==='yes'&&'New grads welcome',offer.timing==='class2027'&&'Class of 2027'].filter(Boolean).join(' · ')
  return <section aria-label="Explore offices" className="xp-guide xp-offices xp-glass">
    <div className="xp-head">
      <button className="xp-link" onClick={()=>row && dots.length>1?choose(''):(returnTo??back)()}><ArrowLeft size={14}/>{row && dots.length>1?'Office list':lens==='drive'?'Drive planner':fromBrief?'My brief':returnTo?'Back to filters':'Area guide'}</button>
      <button className="xp-icon" aria-label="Close offices" onClick={back}><X size={16}/></button>
    </div>
    {row && chosen?<div className="xp-guide-body" key={row.id}>
      <h2>{row.name}</h2><p className="xp-address">{row.office.address} · {row.office.city} {row.zip}</p>
      {check?.checked&&<p className="xp-time-hint">{streetTime(check,row.id)}</p>}
      {analyze&&<StudyHere click={()=>analyze(chosen)} m={measurement}/>}
      {(phone||website)&&<div className="xp-contact">
        {phone&&<a className="xp-link" href={'tel:+1'+phone}><Phone size={13}/>{row.office.phone}</a>}
        {website&&<a className="xp-link" href={website} target="_blank" rel="noreferrer"><Globe size={13}/>Website<ArrowUpRight size={12}/></a>}
      </div>}
      {!['equity','path','ad','office'].includes(chosen.bin.id)&&<>
        <p className="xp-bin-name"><Color bin={chosen.bin}/>{chosen.bin.label}</p>
        <p className="xp-info">{chosen.bin.info}</p>
      </>}
      {cluster&&planner.travel&&route&&!!route[0]&&!!route[1]&&<button className="xp-drive-here" onClick={()=>drive(chosen)}>
        <CarFront size={15}/><span>{both(route[0],route[1])} · {inRange(route,planner.limits)?'Fits limits':'Over limit'}
        <small>From your home pin · No traffic</small></span><ChevronRight size={13}/></button>}
      {cluster&&(building||street)&&<div className="xp-web">
        {building&&<button className="xp-link" onClick={()=>cluster(building)}>At this address · {building.dots.length} offices <ArrowUpRight size={13}/></button>}
        {street&&<button className="xp-link" onClick={()=>cluster(street)}>{street.dots.length} nearby on {street.name} <ArrowUpRight size={13}/></button>}
        <p>Separate directory listings. Verify suites and relationships.</p>
      </div>}
      {site && <div className="xp-web">
        <button className="xp-link" onClick={()=>showSite(site.offices)}>Map {site.offices.length} offices sharing this site<ArrowUpRight size={14}/></button>
        <p>{site.domain} · Verify each affiliation.</p>
      </div>}
      {lens==='compare' && traits.filter(Boolean).map(id=>{
        const f=row.facts.get(id)
        return <p key={id} className="xp-info"><b>{index.byOption.get(id)?.label}</b> · {f?f.kind==='lead'?'Lead':'Documented':'Unknown'}</p>
      })}
      {ad && <button className="xp-ad" onClick={()=>open(row.id,ad.listing.ad.id)}>{ad.listing.ad.status==='confirmed_open'?'Confirmed opening':'View ad'} · {titles[ad.listing.ad.title]} <ArrowUpRight size={14}/></button>}
      {ad&&<p className="xp-caption">{adDate(ad.listing)}</p>}
      {terms&&<p className="xp-info">{terms}</p>}
      {(path||mentor)&&<div className="xp-read">
        <h3>{path?(equity(row)?'Buy-in mentioned':'Group partnership lead'):(documented(row,'mentorship')?'Mentorship':'Mentorship lead')}</h3>
        <p>{(path??mentor)?.detail}</p>
      </div>}
      {hours&&<details className="xp-method xp-hours-source"><summary>Posted office hours</summary>
        <p>{hours.note.text}</p><a className="xp-link" href={hours.note.link} target="_blank" rel="noreferrer">Source · {hours.note.date}<ArrowUpRight size={13}/></a></details>}
      {row.names>0&&<p className="xp-info">{amount(row.names,'name')} on the office roster. Verify current schedules and visiting dentists.</p>}
      {!!facts?.length && <div className="xp-tags">{facts.slice(0,8).map(([k])=><span key={k}>{index.byOption.get(k)?.label}</span>)}</div>}
      {estimated(row.office) && <p className="xp-info">Estimated map pin. Confirm the address.</p>}
      <div className="xp-actions">
        <button className="xp-primary" onClick={()=>open(row.id,ad?.listing.ad.id)}>Office profile<ArrowUpRight size={15}/></button>
        <button className="xp-alt" aria-pressed={saved} onClick={()=>book.toggle(row.id)}>{saved?<Check size={15}/>:<Bookmark size={15}/>}{saved?'Saved':'Save'}</button>
      </div>
      <div className="xp-actions">
        <button className="xp-link" onClick={()=>zoom(chosen)}><Crosshair size={14}/>Zoom to dot</button>
        <button className="xp-link" onClick={()=>drive(chosen)}><CarFront size={14}/>Drive here</button>
      </div>
    </div>:<div className="xp-guide-body">
      <h2>{related?related.name+' · ':''}{amount(found.length,'office')}</h2>
      {related&&<p className="xp-info">{related.type==='building'?'The street address matches. Verify suites, practice identities and any affiliations.':'A cluster of mapped practices with this street name, each within ¾ mile of a common office. Check entrances and road access.'}</p>}
      {(q||dots.length>12)&&<label className="xp-text-input"><Search size={15}/><input type="search" value={q}
        aria-label="Search these offices" placeholder="Name, address, city or ZIP" onChange={e=>{search(e.target.value);show(60)}}/></label>}
      <div className="xp-results">{found.slice(0,limit).map(({row,bin})=>{
        const roles=ads.get(row.id)
        const badge=roles?.length?[bin.id!=='ad'&&bin.id!=='grad'&&bin.id!=='class'?bin.label:'',
          roles.length===1?'Checked ad':amount(roles.length,'checked ad'),trainees(row,ads)?'New grads welcome':''].filter(Boolean).join(' · '):bin.label
        return <button key={row.id} onClick={()=>choose(row.id)}>
        <Color bin={bin}/><span><strong>{row.name}</strong><small>{row.office.address} · {row.zip}</small>
          {check?.checked&&<small className="xp-time-hint">{streetTime(check,row.id)}</small>}
          <small>{badge}</small>
          {!!roles?.length&&<small className="xp-checked">{roles.length===1?adDate(roles[0].listing):
            roles.every(p=>p.listing.ad.posted)?'See posting dates':'Some posting dates unknown'}</small>}
        </span><ChevronRight size={14}/>
      </button>})}</div>
      {!found.length&&<p className="xp-info">No offices match this search. <button className="xp-link" onClick={()=>search('')}>Clear search</button></p>}
      {found.length>limit&&<button className="xp-link" onClick={()=>show(n=>n+60)}>Show {Math.min(found.length-limit,60)} more<ChevronDown size={14}/></button>}
    </div>}
  </section>
}
