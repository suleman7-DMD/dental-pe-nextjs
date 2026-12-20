'use client'

import {useMemo, useState} from 'react'
import {ArrowLeft, ArrowRight, Bookmark, BriefcaseBusiness, CarFront, ChevronRight, CircleHelp, Compass, MapPin, Plus, RotateCcw, Scale, Star, TriangleAlert} from 'lucide-react'
import {income, number} from '@/lib/directory/markets'
import {shortDate} from '@/lib/directory/edition'
import {alternatives, defaults, withRule, type Fit, type Preferences, type Result, type Search} from '@/lib/opportunities/recommend'
import {roleFilters} from '@/lib/opportunities/roles'
import {useFinder} from './context'
import {DailyLink} from '../jobs/dashboard'
import {DailyBrief,useHighlights} from '../jobs/brief'
import {ChipBar} from './preferences'
import {OfficeRow} from './office'

export const qty = (n:number, one='office', many=one+'s') => number(n)+' '+(n === 1 ? one : many)
export function whyArea(area: Result, p: Preferences, search: Search) {
  const n = area.matches.length
  if (p.goal === 'scout') {
    if (area.gap) return area.gap
    return number(area.market.residents)+' residents per listed office here. Within 4 miles, '+number(area.radius?.ratio)+
      (search.typical?' vs a typical '+number(search.typical)+'.':' per office.')
  }
  if (!n) return 'No matching office here with these preferences.'
  if (area.adOffices) {
    const count=area.adOffices
    const others=n-count
    const start=qty(count)+(count===1?' has':' have')+' a recently checked ad'
    if (search.positive.length) return start+' among your best matches. '+qty(n)+' fit at least one preference.'
    return start+'. '+(others?qty(others,'other office')+' to approach here.':'Confirm availability before visiting.')
  }
  const onlyRoles = search.positive.every(rule=>rule.id==='dentist_role' || roleFilters.some(([id])=>id===rule.id))
  if (onlyRoles && area.roleSites > 1) {
    const sites = area.matches.filter(f=>f.quality===area.best && (f.row.roleInfo?.rank ?? 0)>=2)
    const title = sites.every(f=>f.row.roleInfo?.kind==='associate') ? 'associate' : 'dentist'
    const fullTime = sites.filter(f=>f.row.roleInfo?.schedule==='Full-time').length
    return number(sites.length)+' of '+qty(area.offices.length)+' mention '+title+' roles.'+
      (fullTime===1 ? ' Start with the full-time role.' : fullTime>1 ? ' Full-time work is mentioned at '+number(fullTime)+'.' : ' Check each role directly.')
  }
  if (search.positive.length) {
    const exact = area.matches.filter(f => f.exact === search.positive.length).length
    const leads = area.full - exact
    const reasons = []
    if (exact) reasons.push(qty(exact,'documented match','documented matches'))
    if (leads) reasons.push(qty(leads,'related lead'))
    if (n-area.full) reasons.push(qty(n-area.full,'partial match','partial matches'))
    return reasons.join(' · ') + ' among '+qty(area.offices.length)+'. ' +
      (area.roles ? qty(area.roles,'role lead')+' to check.' : area.careers ? qty(area.careers,'careers page')+' to check.' : 'Ask about openings.')
  }
  const first = area.matches.find(f => f.role)
  if (first) {
    const job = first.row.work?.text || ''
    if (first.row.roleInfo?.mismatch)
      return 'A dentist posting points here, but its suite or ZIP differs. Verify the location first.'
    if (first.row.roleInfo?.file)
      return 'One practice keeps dentist applications on file. There are '+qty(n-1,'other office')+' to try.'
    if (first.row.roleInfo?.requirements)
      return 'One site explains how dentists can apply. Ask whether this office is recruiting now.'
    const role = /part[ -]time/i.test(job) ? 'part-time' : /full[ -]time/i.test(job) ? 'full-time' :
      /associate dentist/i.test(job) ? 'associate' : 'dentist'
    if (area.careers > 1 && first.row.jobs) {
      if (role === 'full-time' || role === 'part-time') return 'A '+role+' role to check, plus '+qty(n-1,'other office')+' to approach.'
      return qty(area.careers,'careers page')+' across '+qty(n)+'. Start with the '+role+' role'+(/digital practice/i.test(job) ? ' in a digital practice' : '')+'.'
    }
    return 'One site mentions '+(role === 'associate'?'an ':'a ')+role+' role. '+(n>1?qty(n-1,'other office')+' to try here.':'Ask if it’s still open.')
  }
  if (area.careers) return qty(n)+' to try and '+qty(area.careers,'careers page')+' to check. Ask about dentist openings.'
  return qty(n)+' to contact'+(area.teamPages ? ', including '+area.teamPages+' with multiple names on an office page.' : '. No careers links on file.')
}

function caution(r: Result, p: Preferences) {
  const weaker = r.offices.length - r.stronger
  if (p.goal === 'scout') {
    const risks = [weaker && qty(weaker)+' backed by records alone',r.market.reviews && qty(r.market.reviews,'unresolved record')].filter(Boolean)
    return risks.length ? risks.join(' · ')+'. Verify local supply.' : 'Check for missing offices and patient travel.'
  }
  if (r.matches[0]?.row.contact) return 'Confirm the top office’s address and name.'
  if (r.matches.some(f => f.row.office.profile?.paymentConflict) && p.rules.some(rule => rule.id.startsWith('plan_')))
    return 'Conflicting plan listings are hidden.'
  if (p.rules.some(rule => ['out_of_network','network','fee_for_service','ppo','medicaid_mentioned','adult_medicaid','kids_medicaid'].includes(rule.id)))
    return 'Billing notes for '+r.payment+' of '+r.offices.length+' offices. Confirm individual plans.'
  if (r.matches.some(f => f.hits.some(h => h.kind === 'lead'))) return 'Related leads need direct confirmation.'
  if (p.rules.some(r=>r.mode==='avoid')) return 'Unknowns remain. Ask about anything you want to avoid.'
  if (p.rules.length > 0) return r.matches.some(f=>f.hits.some(h=>h.scope==='practice')) ? 'Some statements are practice-wide. Confirm this location.' : ''
  if (r.adOffices) return r.matches.length<10?'Fewer backup options if an ad has closed.':'Check that these roles are still open.'
  if (!r.roles) return ''
  if (r.matches.length < 10) return 'Fewer backup options if the role has closed.'
  if (r.roles === 1 && r.matches.length >= 20) return 'More offices to approach, but only one mentions a dentist role.'
  return ''
}

export function AreaFacts({area:r}: {area:Result}) {
  const {prefs,index} = useFinder()
  const m = r.market
  const strongRatio = r.stronger && m.population ? Math.round(m.population / r.stronger) : null
  return <details className="of-evidence">
    <summary>Market &amp; evidence <ChevronRight size={16}/></summary>
    <div className="of-stat-list">
      <div><span>All general offices</span><b>{number(m.offices)}</b></div>
      <div><span>Website or review</span><b>{r.stronger} of {m.offices}</b></div>
      <div><span>Billing notes or plan statements</span><b>{r.payment} of {m.offices}</b></div>
      <div><span>Office team rosters</span><b>{r.offices.filter(o => o.names).length} of {m.offices}</b></div>
      <div><span>Unresolved records</span><b>{number(m.reviews)}</b></div>
      <div><span>Residents</span><b>{number(m.population)}{m.populationMargin != null && ' ± '+number(m.populationMargin)}</b></div>
      <div><span>Median household income</span><b>{income(m)}{m.incomeMargin != null && ' ± $'+number(m.incomeMargin)}</b></div>
      <div><span>Residents per land mi²</span><b>{number(r.density)}</b></div>
      {r.ruralPct != null && <div><span>Residents outside urban areas · 2020</span><b>≈{r.ruralPct}%</b></div>}
      <div><span>Residents per listed office</span><b>{number(m.residents)}{m.residentMargin != null && ' ± '+number(m.residentMargin)}</b></div>
      <div><span>With records-only offices omitted</span><b>{number(strongRatio ?? undefined)}</b></div>
      {r.radius?.ratio && <div><span>Within 4 miles · {number(r.radius.supply)} offices</span><b>{number(r.radius.ratio)} residents per office</b></div>}
      {r.radius?.ratio && index.typical && <div><span>Typical 4-mile ratio · median of {index.regions.filter(a=>a.supplyFloor).length} comparable areas</span><b>{number(index.typical)} residents per office</b></div>}
      <div><span>2023 dental employers incl. specialists</span><b>{number(m.dentalEstablishments)}</b></div>
    </div>
    {!!r.gap && <p className="of-caution"><TriangleAlert size={15}/>{r.gap} Excluded from ownership rankings.</p>}
    <p>ACS 2020–24 estimates for ZIP areas. Margins reflect Census sampling only. Postal lines can differ. Household income does not predict pay or insurance.</p>
    <p>All listed offices count toward supply, even {prefs.stronger ? 'while records-only offices are hidden' : 'when filtering'}. Unresolved records can be duplicates or missing offices. People cross ZIPs for care.</p>
    <a className="of-link" href={'/directory?tab=map&zip='+r.zip+(m.nearby?'&nearby=1':'')}>Open detailed map tools <ArrowRight size={14}/></a>
  </details>
}

export function SaveArea({zip}: {zip:string}) {
  const {journal,saveArea} = useFinder()
  const active = journal.value.areas.includes(zip)
  return <button type="button" className="of-link" aria-pressed={active} aria-label={(active?'Unsave':'Save')+' area '+zip}
    onClick={() => saveArea(zip)}><Star size={16} fill={active ? 'currentColor' : 'none'}/>{active?'Area saved':'Save area'}</button>
}

function Recommendation({r, rank}: {r:Result; rank:number}) {
  const {search,prefs:p,selectArea,setHover,hover} = useFinder()
  const context = [
    p.setting === 'rural' ? 'About '+Math.round(r.ruralPct ?? 0)+'% of residents outside urban areas' :
      p.setting !== 'all' && r.density && number(r.density)+' residents/mi²',
    (p.minIncome || p.maxIncome) && income(r.market)+' median household income'+(r.market.incomeMargin?' ± $'+number(r.market.incomeMargin):''),
    p.stronger && r.stronger+' of '+r.offices.length+' offices with a website match or review',
  ].filter(Boolean)
  const warning = caution(r,p)
  return <section className="of-recommendation" data-zip={r.zip} aria-label={r.name+' '+r.zip} data-highlight={hover === r.zip}>
    <button className="of-area-title" onClick={() => selectArea(r.zip)} onMouseEnter={() => setHover(r.zip)} onMouseLeave={() => setHover('')}
      onFocus={() => setHover(r.zip)} onBlur={() => setHover('')}>
      <span className="of-number">{rank}</span>
      <span className="of-title-text">{r.name} <span>{r.zip}</span></span><ChevronRight size={19}/>
    </button>
    <p className="of-why">{whyArea(r,p,search)}</p>
    {!!context.length && <p className="of-watch">{context.join(' · ')}</p>}
    {p.goal === 'scout' && <p className="of-watch">{warning}</p>}
    <div className="of-office-group">
      {r.matches.slice(0,2).map((f,i) => <OfficeRow key={f.row.id} fit={f} primary={i === 0}/>)}
    </div>
    {p.goal === 'job' && warning && <p className="of-watch">{warning}</p>}
    <div className="of-area-foot"><button className="of-link" onClick={() => selectArea(r.zip)}>
      {r.matches.length > 2 ? 'See all '+number(r.matches.length)+' offices' : 'Explore '+r.zip}<ArrowRight size={15}/></button>
      <SaveArea zip={r.zip}/>
    </div>
  </section>
}

export function ListOffices({rows, showCity=false, limit=15}: {rows:Fit[]; showCity?:boolean; limit?:number}) {
  const [count, setCount] = useState(limit)
  return <div className="of-office-group of-list">{rows.slice(0,count).map(f => <OfficeRow key={f.row.id} fit={f} showCity={showCity} primary/>)}
    {rows.length > count && <button className="of-link of-more" onClick={() => setCount(count+limit)}><Plus size={15}/> Show {Math.min(rows.length-count,limit)} more</button>}
  </div>
}

function NoResults() {
  const {prefs:p,index,apply,screens,search,show,selectArea,preview,endPreview} = useFinder()
  const times = screens[p.home]?.times
  const changes = useMemo(() => alternatives(index,p,times),[p,index,times])
  if (search.matches.length) return <div className="of-empty"><Compass/>
    <h2>Check coverage before comparing areas</h2>
    <p>{qty(search.matches.length)} within your preferences. These areas lack evidence for a reliable supply comparison. Start with the largest lists.</p>
    {search.unranked.map(r =>
      <button key={r.zip} className="of-result-line" onClick={()=>selectArea(r.zip)}>
        <span><strong>{r.name} · {qty(r.matches.length)}</strong><small>{r.gap}</small></span><ChevronRight size={15}/></button>)}
    <button className="of-primary" onClick={() => show('list')}>Review the offices</button>
    <button className="of-link" onClick={() => apply({...p, goal:'job'})}>Rank by job leads instead</button>
  </div>
  if (preview) return <div className="of-empty"><Compass/>
    <h2>No matching offices in this preview</h2>
    <p>There may be no evidence for {preview.label} here, or your existing limits may rule these offices out.</p>
    <button className="of-primary" onClick={endPreview}>Return to my search</button>
    <button className="of-link" onClick={()=>show('colors')}>Highlight something else</button>
  </div>
  return <div className="of-empty"><Compass/>
    <h2>No offices meet this search</h2>
    <p>Evidence may be missing. {p.rules.some(r=>r.id.startsWith('plan_') && !r.leads) ? 'Plan directories count only when leads are included.' : 'Try one change at a time.'}</p>
    {changes.slice(0,3).map(({label,amount,next}) => <button key={label} className="of-suggest" onClick={() => apply(next)}>{label}<b>{qty(amount)}</b></button>)}
    <button className="of-link" onClick={() => apply({...defaults,goal:p.goal,homes:p.homes})}><RotateCcw size={15}/>Clear preferences</button>
  </div>
}

export function DriveNotice() {
  const {prefs:p,screens,show,apply} = useFinder()
  const road = screens[p.home]
  if (!p.home || road?.times) return null
  return <section className="of-empty" role="status"><CarFront/>
    <h2>{road?.error ? 'Drive estimates unavailable' : 'Checking both drives…'}</h2>
    <p>{road?.error || 'Calculating road times from '+p.home+'. The first comparison can take a few seconds.'}</p>
    {road?.error && <button className="of-primary" onClick={road.retry}>Try again</button>}
    <button className="of-link" onClick={() => show('drive')}>Edit commute</button>
    <button className="of-link" onClick={() => apply({...p,home:''})}>Continue without a drive limit</button>
  </section>
}

function OneArea({r}: {r:Result}) {
  const {prefs,selectArea,search,show} = useFinder()
  const [all,reveal] = useState(false)
  const more = r.offices.flatMap(o=>search.byId.get(o.id) || []).filter(f=>!f.eligible)
  const expanded = [...r.available,...more]
  return <>
    <div className="of-back"><button className="of-link" onClick={() => selectArea('')}><ArrowLeft size={16}/> All recommendations</button>
      <SaveArea zip={r.zip}/></div>
    <h1>{r.name}</h1>
    <p className="of-sub"><MapPin size={15}/>{r.market.city}, IL {r.zip} · {qty(r.market.offices)} listed</p>
    <MapPreview/>
    <ChipBar/>
    <p className="of-why">{whyArea(r,prefs,search)}</p>
    {!!r.matches.length && <p className="of-watch">{caution(r,prefs)}</p>}
    <AreaFacts area={r}/>
    <div className="of-inline">
      <h2>{all ? 'All listed offices' : prefs.goal === 'job' ? 'Offices to try' : 'Offices to study'}</h2>
      <button className="of-link" onClick={() => show('compare')}><Scale size={15}/> Compare</button>
    </div>
    {!r.offices.length && <p>No listings here. Check nearby areas and verify coverage.</p>}
    {expanded.length > r.matches.length && <button className="of-link" onClick={() => reveal(!all)}>
      {all ? 'Show preference matches only' : 'See all '+qty(expanded.length)+' here, including those outside your search'}</button>}
    <ListOffices key={r.zip} rows={all ? expanded : r.matches} showCity/>
  </>
}

function MapPreview() {
  const {preview,prefs,index,apply,endPreview} = useFinder()
  if (!preview) return null
  const count = index.counts.get(preview.id)
  const leads = !count?.documented && !!count?.lead
  return <div className="of-preview">
    <div><strong>Map preview · {preview.label}</strong><button onClick={endPreview}>End preview</button></div>
    {!prefs.rules.some(r=>r.id===preview.id) && !!(count?.documented || count?.lead) &&
      <button onClick={()=>apply(withRule(prefs,preview.id,{mode:'prefer',leads}))}>
        <Plus size={14}/>{leads ? 'Prefer these leads' : 'Prefer documented matches'}</button>}
  </div>
}

function CountSummary() {
  const {prefs:p,search:q,show,index} = useFinder()
  const home = index.byZip.get(p.home)
  const other = p.homes.find(z => z !== p.home)
  if (!q.positive.length && !p.home) return null
  return <div className="of-summary" role="status">
    {!!q.positive.length && <div className="of-insight">
      <strong>{number(q.exact)} fully documented</strong>
      {q.full > q.exact && ' · '+number(q.full-q.exact)+' with leads'}
      {q.matches.length > q.full && ' · '+number(q.matches.length-q.full)+' partial'}
      {q.eligible > q.matches.length && ' · '+number(q.eligible - q.matches.length)+' unconfirmed'}
      {q.positive.length > 1 && !q.full && !!q.matches.length && <small>No office matches every preference.</small>}
    </div>}
    {p.home && <button className="of-home-line" onClick={() => show('drive')}><CarFront size={16}/><span>
      <b>{number(q.matches.length)} in reach from {home?.name || p.home}</b>
      <small>{p.morning} min out · {p.evening} back · No traffic data{other && ' · Compare homes'}</small></span><ChevronRight size={16}/></button>}
  </div>
}

export function Results({zip}: {zip:string}) {
  const {search:q,index,prefs:p,show,journal,book,date,open,selectArea,screens,preview} = useFinder()
  const [more, showMore] = useState(0)
  const highlighted=useHighlights()
  const r = q.byZip.get(zip)
  const active = p.home && !screens[p.home]?.times
  const extra = q.ranked.filter(a => !q.picks.includes(a))
  const recent = index.byId.get(journal.value.recent || [...book.ids].at(-1) || '')
  const previous = index.byZip.get(journal.value.lastArea)
  if (active) return <><ChipBar/><DriveNotice/></>
  if (r) return <OneArea key={r.zip} r={r}/>
  const job = p.goal === 'job'
  const roles = job ? q.matches.filter(f=>f.role).length : 0
  return <>
    {highlighted && <DailyBrief/>}
    <div className="of-feed-heading">
      <h1>{highlighted?'Areas to explore':job ? 'Where to start' : 'Where to scout'}</h1>
      <button className="of-link of-compare-mobile" aria-label="Compare areas" onClick={()=>show('compare')}><Scale size={16}/><span>Compare</span></button>
      <button className="of-link" onClick={() => show('method')}><CircleHelp size={15}/>Why these?</button>
    </div>
    {job && !highlighted && <DailyLink/>}
    {!!roles && <div className="of-intro of-role-link">
      <button className="of-link" onClick={()=>show('roles')} aria-label="View dentist role leads">{qty(roles,'role lead')}<ChevronRight size={15}/></button>
      <span>{highlighted?'Directory mentions can overlap ads.':'Confirm openings directly.'}</span>
    </div>}
    {!highlighted && !roles && !preview && !p.home && !p.rules.length && <p className="of-intro">{job ? 'No office-specific dentist roles found. Ask about openings.' :
      'Fewer listed offices per resident, checked across ZIP lines. Verify local competition before investing.'}</p>}
    <MapPreview/>
    <ChipBar/>
    <CountSummary/>
    {!q.picks.length ? <NoResults/> : <>
      {q.picks.map((r,i) => <Recommendation key={r.zip} r={r} rank={i+1}/>)}
      <div className="of-inline of-compare"><button className="of-link" onClick={() => show('compare')}><Scale size={17}/>Compare areas</button>
        <button className="of-link" onClick={() => show('list')}><BriefcaseBusiness size={16}/>All {qty(q.matches.length)}</button></div>
      {extra.slice(0,more).map(r => <button key={r.zip} className="of-result-line" onClick={() => selectArea(r.zip)}>
        <span><strong>{r.name} · {r.zip}</strong><small>{whyArea(r,p,q)}</small></span><ChevronRight size={18}/></button>)}
      {extra.length > more && <button className="of-secondary of-more" onClick={() => showMore(more+10)}><Plus size={16}/>More starting areas</button>}
    </>}
    {recent && <button className="of-result-line" onClick={() => open(recent.id,recent.id===journal.value.recent?journal.value.recentJob:undefined)}><Bookmark size={16}/>Return to {recent.name}<ChevronRight size={16}/></button>}
    {previous && <button className="of-result-line" onClick={() => selectArea(previous.zip)}>Revisit {previous.name} · {previous.zip}<ChevronRight size={16}/></button>}
    <div className="of-footnote">
      <p>{qty(index.rows.length)} · {shortDate(date)}{!job && ' · '+number(q.excludedAreas)+' areas set aside for limited evidence.'}</p>
      <button className="of-link" onClick={() => show('about')}>About this directory</button>
    </div>
  </>
}
