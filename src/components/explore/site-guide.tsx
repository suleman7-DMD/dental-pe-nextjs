'use client'

import {useMemo,useState,type ReactNode} from 'react'
import {ArrowLeftRight,ArrowRight,ArrowUpRight,Bookmark,BookmarkCheck,CarFront,ChartNoAxesColumn,Check,ChevronDown,ChevronRight,ChevronUp,Crosshair,Expand,Home,MapPin,Move,Pin,PinOff,Radius,Scale,SlidersHorizontal,X} from 'lucide-react'
import {number} from '@/lib/directory/markets'
import {estimated} from '@/lib/directory/edition'
import {qty} from '@/lib/explore/insights'
import {adDate,capacityTest,evidence,formatCount,interpret,medianPay,pct,type Evidence} from '@/lib/explore/assessment'
import {intervals} from '@/lib/maps/catchment'
import {directions,rangeText,validRange,type Range} from '@/lib/explore/footprint'
import {officeSite,sameSite,siteKey,townChange,type Measurement,type Site} from '@/lib/explore/study'
import {center,distanceMiles} from '@/lib/opportunities/geography'
import type {AdMap,Dot,Reference,Inventory} from '@/lib/explore/model'
import {useFinder} from '../opportunities/context'
import {MarketPeers} from './peers'
import type {Neighborhoods} from '@/lib/explore/pockets'
import {Access,Links,TeamMix} from './availability'
import type {Watch} from '@/lib/explore/notebook'
import type {RouteCheck} from '@/lib/explore/road-check'
import type {StudyControl} from './use-study'

const tabs=['Summary','People','Supply','Access','Leads','Peers'] as const
const miles=[1,3,4,5]
function ScalePicker({value,change,zip,hold}:{value:Range;change:(r:Range)=>void;zip?:()=>void;hold:()=>void}) {
  const [custom,edit]=useState(false)
  const road=value.unit==='min'
  const other=!road&&!miles.includes(value.value)
  const [radius,set]=useState('')
  const next:Range={unit:'mi',value:Number(radius)}
  return <>
    <div className="xp-distance" role="group" aria-label="Analysis boundary">
      {zip&&<button className="xp-zip" onClick={zip} title="Switch to ZIP guide">ZIP</button>}
      {miles.map(mi=><button key={mi} aria-pressed={!road && value.value===mi}
        onClick={()=>{edit(false);change({unit:'mi',value:mi})}}>{mi} mi</button>)}
      <button aria-label="Custom radius" title="Custom radius" aria-pressed={custom||other}
        onClick={()=>{hold();edit(!custom);set(road?'4':String(value.value))}}>
        {other?value.value:<SlidersHorizontal size={14}/>}
      </button>
      <button aria-label="Drive-time area" title="Drive-time area" aria-pressed={road}
        onClick={()=>{edit(false);change(road?value:{unit:'min',value:10,direction:'to'})}}><CarFront size={16}/></button>
    </div>
    {custom?<form className="xp-range-line" onSubmit={e=>{e.preventDefault();if(validRange(next)){change(next);edit(false)}}}>
      <label>Radius <input aria-label="Radius in miles" type="number" inputMode="decimal" min=".25" max="15" step=".01" required
        value={radius} onChange={e=>set(e.target.value)}/> mi</label>
      <small>0.25–15 mi</small>
      <button type="submit" className="xp-link" disabled={!validRange(next)}><Check size={14}/>Apply</button>
    </form>:road?<>
      <div className="xp-range-line" role="group" aria-label="Drive time">
        {intervals.map(n=><button key={n} aria-pressed={n===value.value} onClick={()=>change({...value,value:n})}>{n} min</button>)}
      </div>
      <div className="xp-range-line" role="group" aria-label="Drive direction">
        {(['to','from','both'] as const).map(dir=><button key={dir} aria-pressed={dir===(value.direction??'from')}
          onClick={()=>change({...value,direction:dir})}>{directions[dir]}</button>)}
      </div>
    </>:null}
  </>
}

function ScaleChart({rings,current,choose}:{rings:Measurement[];current:Measurement;choose:(r:Range)=>void}) {
  const driving=current.study.range.unit==='min'
  const values=rings.includes(current)||current.study.range.unit==='min'?rings:
    [...rings,current].sort((a,b)=>a.study.range.value-b.study.range.value)
  const max=Math.max(1,...values.map(m=>m.ratio??0))
  return <div className="xp-scale-chart">
    <div className="xp-subhead"><b>Residents per office</b><small>{driving?'By drive time':'By radius'}</small></div>
    <div>{values.map(m=>{
      const r=m.study.range,n=m.ratio
      return <button key={r.value} aria-pressed={m===current} aria-label={rangeText(r)+(driving?', ':' radius, ')+formatCount(n)+' per office, '+qty(m.dots.length,'office')}
        title={formatCount(m.demand.population)+' residents · '+qty(m.dots.length,'office')}
        onClick={()=>choose(r)}>
        <strong>{formatCount(n)}</strong>
        <i><b style={{height:(n?Math.max(n/max*100,6):0)+'%'}}/></i>
        <small>{r.value} {r.unit}</small>
      </button>
    })}</div>
  </div>
}

function Workplaces({m}:{m:Measurement}) {
  const {work,resident,balance,retail,health,education}=m.demand.employment
  const max=Math.max(1,work,resident)
  return <div className="xp-workplaces">
    <div className="xp-subhead"><b>Work & home · 2024</b><small>{balance?balance.toFixed(2)+'×':'Limited comparison'}</small></div>
    <p className="xp-caption">Primary jobs in all industries</p>
    <div><span>At workplaces here</span><i><b style={{width:100*work/max+'%'}}/></i><strong>{formatCount(work||null)}</strong></div>
    <div><span>Held by residents</span><i><b style={{width:100*resident/max+'%'}}/></i><strong>{formatCount(resident||null)}</strong></div>
    <p className="xp-info">{m.shape.partial?'This area extends beyond the study boundary. Counts are partial.':
      !balance?'The comparison requires 1,000 jobs in each count.':
        balance>=1.5?'Jobs concentrate here. Ask employers about benefits and employees about lunchtime access.':
        balance<=.65?'Many more jobs are held by residents than located here. Explore commuter routes and evening demand.':
        'Similar totals can hide people traveling in opposite directions. Check actual patient origins.'}</p>
    {balance&&<p className="xp-caption">Workplace mix includes {pct(health/work*100)} health & social services, {pct(retail/work*100)} retail and {pct(education/work*100)} education.</p>}
    <p className="xp-caption">Census LODES · Administrative estimates. Jobs cannot establish in-person attendance, patient volume or hiring.</p>
  </div>
}
function People({m}:{m:Measurement}) {
  const d=m.demand
  const rows:[string,number|null][]=[
    ['Under 18',d.under18Pct],['Age 65+',d.over65Pct],['Households at $100k+',d.highIncomePct],
    ['Bachelor’s or higher · 25+',d.bachelorsPct],['Owner-occupied',d.ownerOccupiedPct],['Units built since 2020',d.recentHousingPct],
  ]
  return <>
    <div className="xp-subhead"><b>{formatCount(d.households)} households</b><small>{formatCount(m.density)} residents / mi²</small></div>
    <div className="xp-shares">{rows.map(([name,value])=><div key={name}><span>{name}</span><i><b style={{width:(value??0)+'%'}}/></i><strong>{pct(value)}</strong></div>)}</div>
    <p className="xp-caption">About {formatCount(d.recentHousingUnits)} units built since 2020 in the selected area. The Census model allocates new homes using older block locations.</p>
    <Workplaces m={m}/>
    {!!d.municipalities.length&&<div className="xp-towns">
      <h3>Municipal trends</h3>
      <p className="xp-caption">Whole towns, ordered by residents in this boundary. July 2020–25 population change and reported 2025 units authorized.</p>
      {d.municipalities.slice(0,4).map(({town:t,residents})=>{
        const change=townChange(t),v=t.population,lo=Math.min(...v),spread=Math.max(...v)-lo
        return <div key={t.code} title={v.map((n,i)=>(2020+i)+' · '+number(n)).join(' / ')}>
          <span><b>{t.name}</b><small>{number(v[0])} → {number(v[5])}</small></span>
          <svg width="55" height="25" viewBox="0 0 55 25" aria-hidden="true"><polyline stroke="currentColor" strokeWidth="2" fill="none" strokeLinejoin="round" strokeLinecap="round"
            points={v.map((n,i)=>(2+10*i)+','+(spread?22-19*(n-lo)/spread:12)).join(' ')}/></svg>
          <span><b>{change!=null&&change>0?'+':''}{pct(change)}</b><small>{formatCount(t.units)} units</small></span>
          <small>~{formatCount(residents)} local residents assigned to {t.name}</small>
        </div>
      })}
      <p className="xp-caption">Permits can go unbuilt. A dash means there was no unique, fully reported match.</p>
    </div>}
  </>
}

type List=(dots:Dot[],reference?:boolean)=>void
function Supply({m,f,list}:{m:Measurement;f:Evidence;list:List}) {
  const [amount,assume]=useState(50)
  const test=capacityTest(m,f,amount/100)
  return <>
    <div className="xp-subhead"><b>Office rosters</b><small>{f.roster.length} of {m.dots.length} offices</small></div>
    {f.roster.length?<p className="xp-info">{qty(f.names,'name')} on location pages. A dentist can visit multiple sites. {m.dots.length-f.roster.length} sites lack a local count.</p>:
      <p className="xp-info">No office-level rosters here. Group pages cannot establish local staffing.</p>}
    <TeamMix dots={m.dots} list={list}/>
    {test&&<div className="xp-scenario">
      <div className="xp-subhead"><b>Capacity scenario</b><strong>{formatCount(test.ratio)}</strong></div>
      <label>Weight per extra roster name <b>{amount}%</b>
        <input type="range" min="0" max="100" step="5" aria-label="Extra roster name weight" value={amount} onChange={e=>assume(+e.target.value)}/>
      </label>
      <p>At one unit per office plus {amount}% for each of {test.added} extra names, that’s {formatCount(test.ratio)} residents per assumed unit. Actual clinical hours and patient volume are unknown.</p>
    </div>}
    <p className="xp-caption">Office-level evidence · categories can overlap. A dash means no qualifying evidence here.</p>
    <Links list={list} rows={[
      ['Named rosters',f.roster],['Multiple dentists stated',f.teams],['Multispecialty mentions',f.mixed],['Evening hours',f.evening],['Weekend hours',f.weekend],
      ['Network mentions',f.network],['PPO mentions',f.ppo],['Adult or child Medicaid',f.medicaid],['Membership plans',f.membership],
      ['Independent statements',f.independent],['Private or owner statements',f.owners],['DSO support',f.dso],
      ['Treatment room mentions',f.rooms],['Estimated pins',f.estimated],
    ]}/>
    <p className="xp-caption">Verify exact plans, treating dentists and shifts. Support can coexist with dentist ownership.</p>
  </>
}
function Leads({f,list,jobNote}:{f:Evidence;list:List;jobNote:string}) {
  const {open}=useFinder()
  return <>
    {jobNote?<p className="xp-info">{jobNote}</p>:<div className="xp-site-ads">
      <div className="xp-subhead"><b>{qty(f.listed.length,'checked ad')}</b><small>{qty(f.jobs.length,'office')}</small></div>
      {f.listed.slice(0,3).map(({listing:l})=><button key={l.ad.id} onClick={()=>open(l.ad.office,l.ad.id)}>
        <b>{f.jobs.find(d=>d.row.id===l.ad.office)?.row.name}<ArrowUpRight size={13}/></b>
        <small>{adDate(l)}</small>
      </button>)}
      {f.listed.length>3&&<button className="xp-link" onClick={()=>list(f.jobs)}>See all hiring offices<ChevronRight size={14}/></button>}
    </div>}
    <Links list={list} rows={[
      ...(!jobNote?([['New grad ads',f.grad],['Ad + equity mention',f.both]] as [string,Dot[]][]):[]),
      ['Mentorship statements',f.mentors],['Group mentoring leads',f.training],['Equity paths',f.buy],['Group program leads',f.programs],
      ['Career pages',f.careers],['Workload statements',f.volume],['Historical transitions',f.transitions],['Openings or permits on record',f.expansion],
    ]}/>
    <p className="xp-caption">Check hiring and equity terms directly. Transitions are historical. Permits can describe planned work only.</p>
  </>
}

function RouteAudit({m,check:q,list,pin}:{m:Measurement;check:RouteCheck;list:List;pin?:string}) {
  const inside=m.dots.length-q.missed.length-q.unknown.length
  const routed=q.checked?qty(q.routed.length,'office'):'Offices unavailable'
  return <details className="xp-method xp-route-audit">
    <summary><CarFront size={14}/>{pin?pin+' · ':''}Route check <strong>{routed}</strong></summary>
    <p>The guide counts points in the shaded outline. This check follows individual road routes to the street junctions nearest each block and office.</p>
    <div className="xp-route-values">
      <span/><b>Residents</b><b>Offices</b>
      <span>In outline</span><b>{formatCount(m.demand.population)}</b><b>{number(m.dots.length)}</b>
      <span>By route</span><b>{formatCount(q.population)}</b><b>{q.checked?number(q.routed.length):'—'}</b>
    </div>
    {q.checked&&<>
      <p>{inside} of {m.dots.length} offices in the outline also meet the road limit.{!!q.same&&' '+qty(q.same,'office')+' at the pin’s junction included.'}</p>
      <Links rows={[
        ['Within routed limit',q.routed],['In outline only',q.missed],['Reached beyond outline',q.outside],['No street link inside',q.unknown],
      ].filter((row):row is [string,Dot[]]=>Array.isArray(row[1])&&row[1].length>0)} list={dots=>list(dots,pin==='A')}/>
    </>}
    {q.unlinked==null?<p>Block route check unavailable for this data edition.</p>:
      q.unlinked>0?<p>Street links unavailable for about {formatCount(q.unlinked)} residents inside the outline.</p>:null}
    <p>Interpolation can cross small barriers. The route check uses junctions within 500 m, excludes unlinked points and omits travel from the street to the door. Confirm entrance and traffic conditions.</p>
  </details>
}

function CompareSites({control:c,a,b,ads,jobNote,list}:{control:StudyControl;a:Measurement;b:Measurement;ads:AdMap;jobNote:string;list:List}) {
  const values=(m:Measurement)=>{
    const f=evidence(m.dots,ads)
    return [formatCount(m.ratio),formatCount(m.demand.population),number(m.dots.length),medianPay(m),pct(m.demand.under18Pct),
      pct(m.demand.recentHousingPct),formatCount(m.adjusted),f.roster.length?f.names+' / '+f.roster.length:'—',
      jobNote?'—':f.jobs.length,f.buy.length||'—',formatCount(m.demand.employment.work||null),formatCount(m.demand.employment.resident||null)]
  }
  const left=values(a),right=values(b)
  const reversed=useMemo(()=>{
    const range={unit:'mi',value:4} as const
    if(!c.engine||!a.ratio||!b.ratio||c.moving||c.range.unit==='mi'&&c.range.value===4)return
    const first=c.engine.measure({site:a.study.site,range}),second=c.engine.measure({site:b.study.site,range})
    if(!first.ratio||!second.ratio||(a.ratio-b.ratio)*(first.ratio-second.ratio)>=0)return
    return 'The ranking flips at four miles. A has '+number(first.ratio)+' residents per office and B has '+number(second.ratio)+'.'
  },[a,b,c.engine,c.moving,c.range])
  const parts=c.overlap?.parts
  const total=parts?.reduce((x,y)=>x+y,0)??0
  const diff=a.ratio&&b.ratio?Math.round((b.ratio/a.ratio-1)*100):null
  return <>
    <p className="xp-invite">{diff==null?'A ratio is unavailable for at least one point.':
      !diff?'Similar numbers of residents per office.':'B has '+Math.abs(diff)+'% '+(diff<0?'fewer':'more')+' residents per office than A.'}
      {c.overlap&&' Both areas include '+qty(c.overlap.offices,'office')+(c.overlap.residents!=null?' and about '+formatCount(c.overlap.residents)+' of the same residents':'')+'.'}</p>
    {reversed&&<p className="xp-reversal">{reversed} {a.fragile||b.fragile?'A small office count makes this sensitive.':'Check the roads and practices near each edge.'}</p>}
    {parts&&total>0&&<div className="xp-overlap">
      <div aria-hidden="true">{parts.map((value,i)=><i key={i} style={{width:value/total*100+'%'}}/>)}</div>
      {['A only','Shared','B only'].map((label,i)=><span key={label}>{label}<b>{formatCount(parts[i])}</b></span>)}
    </div>}
    <table className="xp-data-table xp-site-table">
      <thead><tr><th>At {c.range.value} {c.range.unit}</th><th>Pin A</th><th>Pin B</th></tr></thead>
      <tbody>{['Per office','Residents','Offices','HH income','Under 18','Newer units','Stress test¹','Names / rosters','Offices with ads','Equity mentions','Jobs here · ’24','Resident jobs · ’24'].map((name,i)=>
        <tr key={name}><td>{name}</td><td>{left[i]}</td><td>{right[i]}</td></tr>)}</tbody>
    </table>
    <p className="xp-caption">¹ Population less its survey margin, with one extra office. {a.fragile||b.fragile?'Small samples can change quickly.':''} {jobNote}</p>
    {c.reference.check&&<RouteAudit pin="A" m={a} check={c.reference.check} list={list}/>}
    {c.current.check&&<RouteAudit pin="B" m={b} check={c.current.check} list={list}/>}
    {a.gap&&<p className="xp-info">A · {a.gap}</p>}{b.gap&&<p className="xp-info">B · {b.gap}</p>}
  </>
}

function ComparePrompt({control:c,inventory,dataPick}:{control:StudyControl;inventory:Inventory;dataPick:(s:Site)=>void}) {
  const site=c.anchor!
  const {notebook}=useFinder()
  const seen=new Set<string>()
  const saved=notebook.watches.filter(w=>{
    const id=w.site.point.join()
    if(sameSite(site,w.site)||seen.has(id))return false
    seen.add(id)
    return true
  })
  const region=inventory.byZip.get(site.zip)?.region
  const origin=center(site.zip)
  const options=inventory.dots.map(d=>({d,distance:distanceMiles(site.point,d.point)}))
    .filter(({distance})=>distance>.25)
    .sort((a,b)=>Number(b.d.row.zip===site.zip)-Number(a.d.row.zip===site.zip)||a.distance-b.distance).slice(0,4)
  return <>
    <div className="xp-read"><h3><MapPin size={15}/>Choose point B</h3>
      <p>Tap anywhere on the map, search for an office or try a nearby address. Both pins will use the same boundary.</p></div>
    {!!saved.length&&<>
      <div className="xp-subhead"><b>Watched locations</b><small>Using {rangeText(c.range)}</small></div>
      <div className="xp-bin-list xp-watch-picks">{saved.map(w=>{
        const d=w.site.office&&inventory.byId.get(w.site.office)
        const shifted=w.site.office&&(!d||!sameSite(w.site,officeSite(d)))
        return <button className="xp-bin" key={siteKey(w)}
          onClick={()=>dataPick(shifted?{point:w.site.point,zip:w.site.zip,label:'Saved pin · Office moved or missing'}:w.site)}>
          <Bookmark size={14}/><span>{w.title}</span><ChevronRight size={13}/></button>
      })}</div>
      <div className="xp-subhead"><b>Nearby alternatives</b></div>
    </>}
    <div className="xp-bin-list">
      {origin&&region&&distanceMiles(site.point,origin)>.01&&<button className="xp-bin" onClick={()=>dataPick({point:origin,zip:site.zip,label:site.zip+' ZIP center'})}>
        <span>{region.name} · ZIP center</span><ChevronRight size={13}/></button>}
      {options.map(({d,distance})=><button className="xp-bin" key={d.row.id} onClick={()=>dataPick(officeSite(d))}>
        <span>{d.row.office.address||d.row.name}</span><b>{distance.toFixed(1)} mi</b><ChevronRight size={13}/>
      </button>)}
    </div>
  </>
}

function DataDetails({m,c}:{m:Measurement;c:StudyControl}) {
  const {demand:d,study:{range,site},dots}=m
  return <details className="xp-method xp-site-method">
    <summary>Sources & coverage</summary>
    <p>{site.point[1].toFixed(5)}, {site.point[0].toFixed(5)} · {rangeText(range)} · {m.shape.squareMiles.toFixed(1)} mi² including water. {qty(dots.length,'mapped general office')}. Directory ZIPs cover {pct(d.trackedPopulationPct)} of modeled residents.</p>
    <p>{formatCount(d.population)} residents{d.marginKnown&&d.population!=null?' ± '+formatCount(d.populationMoe)+' (90% sampling margin)':''} across {qty(d.blockCount,'block point')} in {qty(d.tractCount,'tract')}. 2020–24 ACS totals are allocated by 2020 Census block population or housing. The pooled income median uses household brackets in 2024 dollars.</p>
    {site.street&&<p>The pin is an estimate along a 2025 Census TIGER/Line address range. Verify the street entrance before using a drive time.</p>}
    <p>Block locations can miss new construction. Margins exclude allocation error. Patient flows and utilization are unknown. {m.fragile?'Fewer than 10 offices or 5,000 residents makes this a sensitive comparison.':''}</p>
    {range.unit==='min'&&<p>{rangeText(range)} · OSM roads {c.current.road?.roadDate?.slice(0,10)} · {c.current.road?.snapMeters} m to a routable street. A 160 m grid interpolates up to 320 m from reachable roads. Barriers, access and traffic can alter results.</p>}
    <p><a href="https://lehd.ces.census.gov/data/lodes/LODES8/LODESTechDoc8.5.pdf" target="_blank" rel="noreferrer">Census LODES 8.5</a> · 2024 Illinois primary jobs by workplace and residence block. These totals can include modeled, privacy-protected locations. Residential ratios exclude jobs.</p>
    <p>Municipalities use 2025 TIGER place boundaries. <a href="https://www.census.gov/data/datasets/time-series/demo/popest/2020s-total-cities-and-towns.html" target="_blank" rel="noreferrer">Census population estimates</a> and the <a href="https://www.census.gov/construction/bps/methodology.html" target="_blank" rel="noreferrer">Building Permits Survey</a> describe whole jurisdictions.</p>
  </details>
}

function WatchEditor({m,name,saved,close}:{m:Measurement;name:string;saved?:Watch;close:()=>void}) {
  const {notebook,board}=useFinder()
  const [title,setTitle]=useState(saved?.title??(name+' · '+rangeText(m.study.range)).slice(0,90))
  const [note,setNote]=useState(saved?.note??'')
  const [removing,remove]=useState(false)
  return <form className="xp-point-note" autoComplete="off" onSubmit={e=>{
    e.preventDefault()
    if(!title.trim()||removing)return
    notebook.save({...m.study,title:title.trim(),note:note.trim(),savedAt:board.today,
      boundary:m.study.range.unit==='min'?m.shape.area:undefined})
    close()
  }} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close()}}}>
    <label>Location name<input autoFocus maxLength={90} required value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>Research notes<textarea rows={3} maxLength={3000} value={note} onChange={e=>setNote(e.target.value)}
      placeholder="Lease questions, competitors, follow-up…"/></label>
    <p>{notebook.failed?'Storage unavailable. Your changes may disappear on reload.':
      'Saves this exact point, boundary and notes in this browser. Keep patient details out.'}</p>
    {removing&&saved?<><p>Remove this watch and its notes?</p>
      <div><button type="button" className="xp-link" onClick={()=>remove(false)}>Keep</button>
        <button type="button" className="xp-alt" onClick={()=>{notebook.save(saved,true);close()}}>Remove watch</button></div></>:
      <div>{saved&&<button type="button" className="xp-link" onClick={()=>remove(true)}>Remove</button>}
      <button type="button" className="xp-link" onClick={close}>Cancel</button>
      <button className="xp-primary" disabled={!title.trim()}>{saved?'Update watch':'Save location'}</button></div>}
  </form>
}

type Props={
  control:StudyControl;inventory:Inventory;ads:AdMap;jobNote:string;bench:Reference
  pinned:boolean;lock:(v:boolean)=>void;compact:boolean;toggle:()=>void;close:()=>void
  list:List;zoom:()=>void;zip?:()=>void;choose:(s:Site)=>void;scale:(v:Range)=>void;home:()=>void
  tour?:ReactNode;swap:()=>void;hidden:boolean;pockets?:Neighborhoods;peer:(s:Site)=>void
}
export function SiteGuide({control:c,inventory,ads,jobNote,bench,pinned,lock,compact,toggle,close,list,zoom,zip,choose,scale,home,tour,swap,hidden,pockets,peer}:Props) {
  const {site:s,anchor,range,current,reference,waiting}=c
  const [tab,setTab]=useState<typeof tabs[number]>('Summary')
  const m=current.result
  const {notebook}=useFinder()
  const [editor,edit]=useState('')
  const key=s?siteKey({site:s,range}):''
  const saved=notebook.watches.find(w=>siteKey(w)===key)
  const f=useMemo(()=>m&&evidence(m.dots,ads),[m,ads])
  if(!s)return null
  const summary=m&&f&&interpret(m,f,bench,c.rings)
  const label=(p:Site)=>p.label||inventory.byZip.get(p.zip)?.region.name||'Dropped pin'
  function pinCaution(site:Site) {
    if(site.street)return 'Street estimate'
    if(!site.office)return ''
    const d=inventory.byId.get(site.office)
    if(!d)return 'Office no longer mapped'
    if(!sameSite(officeSite(d),site))return 'Office pin changed since selection'
    return estimated(d.row.office)?'Estimated office pin':''
  }
  const caution=pinCaution(s)
  const loadingError=current.error||reference.error
  const hold=()=>lock(true)
  const comparing=!!anchor
  const active=pinned&&(tab!=='Peers'||range.unit==='mi'&&range.value===3)?tab:'Summary'
  const pickTab=(next:typeof tab)=>{
    hold()
    if(next==='Peers'&&(range.unit!=='mi'||range.value!==3))scale({unit:'mi',value:3})
    setTab(next)
  }
  const canCompare=!!m && !comparing
  const shortened=label(s)
  const bookmark=<button className="xp-icon" disabled={!m||!notebook.loaded} data-saved={!!saved} aria-expanded={editor===key}
    title={saved?'Edit saved point':'Watch location'} aria-label={saved?'Edit saved point':'Watch location'}
    onClick={()=>{hold();edit(editor===key?'':key)}}>{saved?<BookmarkCheck size={17}/>:<Bookmark size={16}/>}</button>
  return <section className="xp-guide xp-area xp-site xp-glass" hidden={hidden} data-pinned={pinned} data-zip={s.zip} data-compact={compact} aria-label="Area guide">
    <div className="xp-head">
      <button className="xp-heading" aria-label="Area guide" aria-expanded={!compact} onClick={toggle}>
        <span className="xp-kicker"><Crosshair size={15}/>{compact?rangeText(range):'Area guide'} <span>{s.zip}</span></span>
        {compact?<ChevronUp size={15}/>:<ChevronDown size={15}/>}
      </button>
      {comparing?<button className="xp-link" onClick={()=>c.setAnchor(undefined)}><X size={13}/>End comparison</button>:
        <button className="xp-pin" aria-pressed={pinned} onClick={()=>{setTab('Summary');lock(!pinned)}}>
          {pinned?<><PinOff size={13}/>Unpin</>:<><Pin size={13}/>Pin area</>}
        </button>}
      <button className="xp-icon" aria-label="Close area guide" onClick={close}><X size={16}/></button>
    </div>
    {compact?<button className="xp-summary" onClick={toggle}>
      <b>{m?qty(m.dots.length,'office'):loadingError?'Unavailable':'Calculating…'}</b><span>{formatCount(m?.ratio)} per office</span><span>{m?medianPay(m):'—'}</span>
    </button>:<div className="xp-guide-body">
      {tour}
      <div className="xp-name">
        <h2 title={anchor?label(anchor):shortened}>{comparing?<><span className="xp-a">A</span> {label(anchor)}</>:shortened}</h2>
        {canCompare&&<button className="xp-link xp-compare" onClick={()=>{hold();c.setAnchor(s);setTab('Summary')}}><Scale size={14}/>Compare</button>}
        {comparing&&!waiting?<button className="xp-link" onClick={()=>{edit('');swap()}}><ArrowLeftRight size={14}/>Swap</button>:bookmark}
        <button className="xp-icon" aria-label="Fit analysis area" title="Fit analysis area" onClick={zoom}><Expand size={15}/></button>
      </div>
      {comparing&&!waiting?<div className="xp-name"><h2 title={shortened}><span className="xp-b">B</span> {shortened}</h2>{bookmark}</div>:
        <p className="xp-pin-hint"><Move size={12}/>{caution?caution+(pinned?' · Drag to refine':' · Click to pin'):!pinned?'Follow cursor · Click to pin':s.office?'At this office · Drag the center to move':s.label===s.zip+' ZIP center'?'ZIP population center · Drag to move':'Drag the center or tap a new point'}</p>}
      {comparing&&!waiting&&(caution||pinCaution(anchor))&&<p className="xp-caption">
        {[pinCaution(anchor)&&'A · '+pinCaution(anchor),caution&&'B · '+caution].filter(Boolean).join(' / ')}. Check the exact placement.
      </p>}
      {pinned&&m&&(editor===key?<WatchEditor key={key} m={m} name={shortened} saved={saved} close={()=>edit('')}/>:
        !comparing&&saved?<button className="xp-saved-point" onClick={()=>edit(key)}><strong>{saved.title}</strong>{saved.note&&<span>{saved.note}</span>}</button>:null)}
      <ScalePicker value={range} change={r=>{if(tab==='Peers')setTab('Summary');scale(r)}} zip={!comparing?zip:undefined} hold={hold}/>
      {range.unit==='min'&&<p className="xp-road-note">{range.direction==='both'?'Each leg within limit':range.direction==='to'?'Travel toward this site':'Travel from this site'} · No traffic · Tolls allowed</p>}
      {c.failed?<p className="xp-error">Local estimates unavailable. <button className="xp-link" onClick={()=>void c.reload()}>Retry</button></p>:
        loadingError?<p className="xp-error" role="status">{loadingError} <button className="xp-link" onClick={()=>void (current.error?current:reference).retry()}>Retry</button></p>:
        !m||!summary||!f||comparing&&!reference.result?<p className="xp-info" role="status">{range.unit==='min'?c.moving?'Release the pin to trace roads…':'Tracing reachable roads…':'Loading Census blocks…'}</p>:
        waiting?<ComparePrompt control={c} inventory={inventory} dataPick={choose}/>:
        comparing?<CompareSites control={c} a={reference.result!} b={m} ads={ads} jobNote={jobNote} list={list}/>:<>
          <div className="xp-stats">
            <div><strong>{formatCount(m.demand.population)}</strong><span>{m.shape.partial?'Partial pop.':'Residents'}</span></div>
            <button disabled={!m.dots.length} onClick={()=>list(m.dots)}><strong>{number(m.dots.length)}</strong><span>Offices<ChevronRight size={11}/></span></button>
            <div><strong>{formatCount(m.ratio)}</strong><span>Per office</span></div>
            <div><strong>{medianPay(m)}</strong><span>HH income</span></div>
          </div>
          <div className="xp-tabs" role="group" aria-label="Local details">{tabs.map(t=><button key={t} aria-pressed={active===t} onClick={()=>pickTab(t)}>{t}</button>)}</div>
          {active!=='Summary'&&active!=='Peers'&&m.gap && <p className="xp-error">{m.gap}</p>}
          {active==='Summary'?<>
            {current.check&&<RouteAudit m={m} check={current.check} list={list}/>}
            {c.rings.length>0&&<ScaleChart current={m} rings={c.rings} choose={scale}/>}
            <div className="xp-read">
              <h3><ChartNoAxesColumn size={16}/>{summary.title}</h3>
              <p>{summary.message} {summary.check}</p>
              {s.zip&&m.other.length>0&&<button className="xp-link" onClick={()=>list(m.other)}>{m.other.length} outside {s.zip}<ChevronRight size={14}/></button>}
            </div>
            <div className="xp-signal-row">
              {(inventory.chosen||inventory.filtered)&&<button disabled={!f.matches.length} onClick={()=>list(f.matches)}>{qty(f.matches.length,'match','matches')}</button>}
              {!jobNote && !!f.jobs.length&&<button data-kind="work" onClick={()=>list(f.jobs)}>{qty(f.listed.length,'checked ad')}</button>}
              {!!f.buy.length&&<button data-kind="buy" onClick={()=>list(f.buy)}>{qty(f.buy.length,'equity mention')}</button>}
              {!!f.mentors.length&&<button onClick={()=>list(f.mentors)}>{f.mentors.length} with mentoring</button>}
            </div>
            {jobNote&&<p className="xp-caption">{jobNote}</p>}
          </>:active==='Peers'?<MarketPeers control={c} pockets={pockets} compare={peer}/>:active==='People'?<People m={m}/>:active==='Supply'?<Supply m={m} f={f} list={list}/>:active==='Access'?<Access dots={m.dots} list={list}/>:<Leads f={f} list={list} jobNote={jobNote}/>}
          {active==='Supply'&&current.check&&<RouteAudit m={m} check={current.check} list={list}/>}
          {active==='Summary'&&pinned&&!!pockets?.samples.length&&!m.gap&&<button className="xp-link xp-view-peers" onClick={()=>pickTab('Peers')}>
            <Scale size={14}/>Find similar neighborhoods<ChevronRight size={13}/></button>}
          {active!=='Peers'&&<div className="xp-actions">
            <button className="xp-primary" disabled={!m.dots.length} onClick={()=>list(m.dots)}>See {qty(m.dots.length,'office')}<ArrowRight size={14}/></button>
            <button className="xp-alt" onClick={home}><Home size={14}/>Set home</button>
          </div>}
          <DataDetails m={m} c={c}/>
        </>}
    </div>}
  </section>
}

export function StudyHere({click,m}:{click:()=>void;m?:Measurement}) {
  return <button className="xp-study-here" onClick={click}>
    <Radius size={18}/><span><strong>Analyze this location</strong>
      <small>{m?rangeText(m.study.range)+' · '+qty(m.dots.length,'office')+(m.ratio?' · '+number(m.ratio)+' per office':''):'Adjust radius or trace a drive area'}</small></span>
    <ArrowRight size={15}/>
  </button>
}
