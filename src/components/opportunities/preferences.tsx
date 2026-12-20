'use client'

import {useEffect, useMemo, useState} from 'react'
import {ArrowRight, Building2, CarFront, Check, ChevronDown, ChevronRight, CircleHelp, CreditCard, Home, MapPinned, Minus, Plus, RotateCcw, Search as SearchIcon, X} from 'lucide-react'
import type {Criterion} from '@/lib/opportunities/evidence'
import {center} from '@/lib/opportunities/geography'
import {countMatches, defaults, minutesSpare, recommend, settings, withRule, type Fit, type Index, type Mode, type Preferences, type Rule} from '@/lib/opportunities/recommend'
import {normalize} from '@/lib/directory/contact'
import {shortDate} from '@/lib/directory/edition'
import {number} from '@/lib/directory/markets'
import {Panel} from '../directory/panel'
import {useFinder, type Editor} from './context'
import type {Screens} from './hooks'

export const editors = {
  practice:{label:'Practice type', short:'Practice', icon:Building2},
  payment:{label:'Insurance & fees', short:'Payment', icon:CreditCard},
  drive:{label:'Home & commute', short:'Commute', icon:CarFront},
  area:{label:'Area preferences', short:'Area', icon:MapPinned},
}
const modes: Record<Mode, string> = {prefer:'Prefer', require:'Must have', avoid:'Avoid'}
export function isPractice(index: Index, id: string) {
  return index.byOption.get(id)?.group === 'practice'
}
export function isActive(p: Preferences, index: Index, key: Editor) {
  if (key === 'drive') return Boolean(p.home)
  if (key === 'area') return !!(p.minIncome || p.maxIncome || p.setting !== 'all' || p.nearby || p.stronger || (p.newOnly && p.goal==='job'))
  return p.rules.some(r => isPractice(index, r.id) === (key === 'practice'))
}

export function Tuning() {
  const {prefs:p, index, show} = useFinder()
  return <div className="of-tuning">
    {(Object.keys(editors) as Editor[]).map(id => {
      const {icon:Icon, label, short} = editors[id]
      const active = isActive(p, index, id)
      return <button className="of-control" type="button" key={id} aria-label={label} data-on={active} onClick={() => show(id)}>
        <Icon size={17}/><span className="of-wide">{id === 'drive' && p.home ? p.home + ' · ' + p.morning + '/' + p.evening + ' min' : label}</span>
        <span className="of-small">{short}</span><ChevronDown className="of-caret" size={14}/>
      </button>
    })}
  </div>
}

export function ChipBar() {
  const {prefs:p, index, show, apply} = useFinder()
  const chips:{label:string; id:Editor; remove:Preferences}[] = p.rules.map(r => ({
    label:(r.mode === 'require' ? 'Must · ' : r.mode === 'avoid' ? 'Avoid · ' : '') +
      (index.byOption.get(r.id)?.label || 'Plan unavailable') + (r.leads ? ' + leads' : ''),
    id:isPractice(index,r.id) ? 'practice' : 'payment', remove:withRule(p,r.id,null),
  }))
  if (p.setting !== 'all') chips.push({label:settings[p.setting],id:'area',remove:{...p,setting:'all'}})
  if (p.minIncome || p.maxIncome) chips.push({label:'Income ' + (p.minIncome ? '$'+p.minIncome/1000+'k' : '') +
    (p.maxIncome ? (p.minIncome ? '–' : '≤ ') + '$'+p.maxIncome/1000+'k' : '+'),id:'area',remove:{...p,minIncome:0,maxIncome:0}})
  if (p.stronger) chips.push({label:'Website or review',id:'area',remove:{...p,stronger:false}})
  if (p.newOnly && p.goal==='job') chips.push({label:'New contacts only',id:'area',remove:{...p,newOnly:false}})
  if (p.nearby) chips.push({label:'Nearby ZIPs',id:'area',remove:{...p,nearby:false}})
  if (p.home && (p.avoidTolls || p.shorter)) chips.push({label:[p.avoidTolls && 'Avoid tolls',p.shorter && 'Shorter first'].filter(Boolean).join(' · '),
    id:'drive',remove:{...p,avoidTolls:false,shorter:false}})
  if (!chips.length) return null
  return <div className="of-chips">{chips.map(({label,id,remove}) => <div key={label}>
    <button onClick={() => show(id)}>{label}</button>
    <button aria-label={'Remove ' + label} onClick={() => apply(remove)}><X size={14}/></button>
  </div>)}
    <button className="of-link" onClick={() => apply({...defaults,goal:p.goal, homes:p.homes})}>Clear all</button>
  </div>
}

type Edit = (value: Preferences) => void

function Option({c, p, change, active}: {c:Criterion; p:Preferences; change:Edit; active?:Rule}) {
  const {index} = useFinder()
  const count = index.counts.get(c.id) || {documented:0,lead:0}
  const patch = (values: Partial<Rule> | null) => change(withRule(p, c.id, values))
  const documented = count.documented
  const flag = active?.leads ?? false
  return <div className="of-option" data-active={!!active}>
    <button type="button" aria-pressed={!!active} aria-label={c.label} className="of-option-line"
      onClick={() => patch(active ? null : {mode:'prefer', leads:c.group === 'plan' && !documented})}>
      <span className="of-box">{active && <Check size={15}/>}</span><span>{c.label}</span>
      <small>{documented || !count.lead ? number(documented) : null}
        {!!count.lead && <em>{documented ? ' + ' : ''}{number(count.lead)} leads</em>}</small>
    </button>
    {active && <div className="of-rule">
      <p>{c.help}</p>
      <div className="of-switch" role="group" aria-label={'Priority for ' + c.label}>
        {(Object.keys(modes) as Mode[]).map(mode => <button key={mode} type="button" aria-pressed={mode === active.mode}
          onClick={() => patch({mode})}>{modes[mode]}</button>)}
      </div>
      {!!count.lead && <label className="of-check"><input type="checkbox" checked={flag} onChange={() => patch({leads:!flag})}/>
        {active.mode === 'avoid' ? 'Also exclude ' : 'Include '}{number(count.lead)} {c.group === 'plan' ? 'directory' : 'related'} leads</label>}
      <p className="of-help">{!documented && !flag
        ? 'No direct statements in this edition.' : active.mode === 'avoid'
          ? 'Excludes known matches. Offices with no evidence can remain.' : active.mode === 'require'
            ? flag ? 'Only direct evidence or the leads you included.' : 'Offices without direct evidence are excluded.'
            : 'Partial matches can appear below stronger matches.'}</p>
    </div>}
  </div>
}

function EvidenceChoices({p, change, practice}: {p:Preferences; change:Edit; practice:boolean}) {
  const {index} = useFinder()
  const [filter,setFilter] = useState('')
  const [more,setMore] = useState(false)
  const group = practice ? 'practice' : 'payment'
  const limit = practice ? 13 : 12
  const options = index.options.filter(opt => opt.group === group)
  const products = index.options.filter(opt => opt.group === 'plan' && normalize(opt.label).includes(normalize(filter)))
  const selected = (opt: Criterion) => p.rules.find(r => r.id === opt.id)
  const missing = p.rules.filter(r => !index.byOption.has(r.id))
  const option = (c: Criterion) => <Option key={c.id} c={c} p={p} change={change} active={selected(c)}/>
  return <div className="of-edit">
    <h3>{practice ? 'Where would you like to work?' : 'How should the office bill?'}</h3>
    <p>Choose any that matter. Counts show offices across the region. Leads need a call to confirm.</p>
    {!practice && <button className="of-link" onClick={() => document.getElementById('of-plan-filter')?.focus()}>
      Find a specific plan <ChevronDown size={15}/></button>}
    <div className="of-options">
      {options.filter((o,i) => i < limit || more || selected(o)).map(option)}
    </div>
    {!more && <button className="of-link" onClick={() => setMore(true)}><Plus size={15}/> More {practice ? 'practice types & job leads' : 'payment options'}</button>}
    {!practice && <section className="of-plans">
      <h3>Specific insurance</h3>
      <p>Directory listings are leads only. A listing cannot establish participation or patient mix. Conflicting entries stay hidden.</p>
      <label className="of-input"><SearchIcon size={16}/><input id="of-plan-filter" type="search" placeholder="Search carrier or product"
        aria-label="Search carrier or product" value={filter} onChange={e => setFilter(e.target.value)}/></label>
      <div className="of-options">{products.map(option)}</div>
      {!products.length && <p>No matching product in this edition. Try a shorter name or confirm directly.</p>}
      {missing.map(r => <button key={r.id} className="of-link" onClick={() => change(withRule(p,r.id,null))}>Remove expired plan <X size={14}/></button>)}
    </section>}
  </div>
}

function AreaChoices({p, change}: {p:Preferences; change:Edit}) {
  const {index} = useFinder()
  const money = (key:'minIncome' | 'maxIncome', label:string) => <label>{label}
    <select value={p[key]} onChange={e => change({...p,[key]:Number(e.target.value)})}>
      <option value={0}>Any</option>
      {[40000,50000,60000,75000,80000,90000,100000,110000,120000,125000,150000,175000,200000,250000].map(n =>
        <option key={n} value={n}>${number(n)}</option>)}
    </select></label>
  return <div className="of-edit of-areas">
    <h3>What feels right?</h3>
    <div className="of-choices">{(Object.keys(settings) as (keyof typeof settings)[]).map(k =>
      <button key={k} aria-pressed={k === p.setting} onClick={() => change({...p, setting:k})}>{settings[k]}</button>)}</div>
    <p>More rural means at least 20% of residents live outside Census urban areas. Suburban density is 1,000–7,999 residents per land mi² and urban is 8,000+. These are rough guides.</p>
    <h3>Median household income</h3>
    <div className="of-pair">{money('minIncome','At least')}{money('maxIncome','At most')}</div>
    {p.maxIncome > 0 && p.minIncome > p.maxIncome && <p className="dir-warning">Choose a maximum at least as high as the minimum.</p>}
    <p>These are estimates for residents (ACS 2020–24). Dentist pay, coverage and patient spending are unknown.</p>
    <h3>Office evidence</h3>
    {p.goal==='job' && !!(p.newOnly || index.handled.size) && <label className="of-check"><input type="checkbox"
      checked={p.newOnly} onChange={()=>change({...p,newOnly:!p.newOnly})}/>Skip {number(index.handled.size)} already contacted or closed out</label>}
    <label className="of-check"><input type="checkbox" checked={p.stronger} onChange={() => change({...p, stronger:!p.stronger})}/>Require an office website match or individual review</label>
    <p>{number(index.rows.filter(r => !r.strong).length)} offices rely on matching records. Hiding them changes your list, but every listed office still counts toward competition.</p>
    <label className="of-check"><input type="checkbox" checked={p.nearby} onChange={() => change({...p, nearby:!p.nearby})}/>Include nearby ZIPs</label>
  </div>
}

export function findPlaces(index: Index, query: string) {
  const q = normalize(query)
  const priority = (r: Index['regions'][number]) => r.zip === q ? 0 : normalize(r.market.city) === q ? 1 : r.zip.startsWith(q) ? 2 : 3
  return index.regions.filter(r => center(r.zip) && !r.market.postal &&
    normalize([r.name, r.market.city, r.zip].join(' ')).includes(q))
    .sort((a,b) => priority(a) - priority(b) || a.zip.localeCompare(b.zip))
}

function Limit({label, value, set}: {label:string; value:number; set:(v:number)=>void}) {
  return <div className="of-limit"><div><span>{label}</span><b>{value} min</b></div>
    <div>
      <button aria-label={'Reduce ' + label} disabled={value<=5} onClick={() => set(value-5)}><Minus size={15}/></button>
      <input aria-label={label} type="range" min={5} max={60} step={5} value={value} onChange={e => set(Number(e.target.value))}/>
      <button aria-label={'Increase ' + label} disabled={value>=60} onClick={() => set(value+5)}><Plus size={15}/></button>
    </div>
  </div>
}

function UniqueOffices({zip,rows}:{zip:string;rows:Fit[]}) {
  const {open}=useFinder()
  const [count,reveal]=useState(20)
  if (!rows.length) return null
  return <details className="of-unique">
    <summary>{number(rows.length)} only from {zip}</summary>
    {rows.slice(0,count).map(({row})=><button key={row.id} onClick={()=>open(row.id)}>
      {row.name} · {row.zip}<ChevronRight size={14}/></button>)}
    {rows.length>count && <button className="of-link" onClick={()=>reveal(count+20)}>Show more</button>}
  </details>
}

function HomeChoices({p, change, drives}: {p:Preferences; change:Edit; drives:Screens}) {
  const {journal, index} = useFinder()
  const previous = journal.value.prefs
  const [query,setQuery] = useState('')
  const areas = findPlaces(index,query).filter(r => !p.homes.includes(r.zip))
  const add = (zip: string) => {
    setQuery('')
    change({...p,homes:[...p.homes, zip],home:p.home || zip})
  }
  const remove = (zip: string) => {
    const homes = p.homes.filter(z => z !== zip)
    change({...p, homes, home:zip === p.home ? homes[0] || '' : p.home})
  }
  const first = drives[p.homes[0]]?.times, second = drives[p.homes[1]]?.times
  const runs = useMemo(()=>p.homes.map((zip,i) => {
    const times = i===0?first:second
    return times && recommend(index,{...p,home:zip},times)
  }),[first,second,index,p])
  const data=p.homes.map((zip,i)=>({zip,run:runs[i],screen:drives[zip]}))
  const [a,b] = data
  const delta = a?.run && b?.run ? a.run.matches.length - b.run.matches.length : 0
  const exclusive=(run:NonNullable<typeof a.run>,other:NonNullable<typeof a.run>) =>
    run.matches.filter(f=>!other.byId.get(f.row.id)?.eligible)
  const selected = data.find(r => r.zip === p.home)
  const before = selected?.screen?.times && (previous.morning !== p.morning || previous.evening !== p.evening) &&
    recommend(index, {...p,morning:previous.morning,evening:previous.evening}, selected.screen.times)
  const old = new Set(before ? before.matches.map(f => f.row.id) : [])
  const entered = selected?.run && before ? selected.run.matches.filter(f => !old.has(f.row.id)) : []
  const exited = before && selected?.run ? before.matches.filter(f => !selected.run?.byId.get(f.row.id)?.eligible) : []
  return <div className="of-edit of-homes">
    <h3>Where might you live?</h3>
    <p>Compare up to two ZIPs using a point near each population center. Static road times exclude traffic.</p>
    {data.map(({zip,screen,run}) => <div key={zip} className="of-home" data-on={p.home === zip}>
      <button className="of-home-use" aria-pressed={p.home === zip} onClick={() => change({...p,home:zip})}>
        <span className="of-radio"/><span><strong>{index.byZip.get(zip)?.name || 'Home'} · {zip}</strong>
        {run ? <><b>{number(run.matches.length)} {run.positive.length ? 'matches' : 'offices'} in reach</b>
          <small>{!!run.positive.length && <>{number(run.exact)} documented{run.full>run.exact && ' · '+number(run.full-run.exact)+' leads'}{run.matches.length>run.full && ' · '+number(run.matches.length-run.full)+' partial'} · </>}{number(new Set(run.matches.flatMap(f=>f.row.jobs?[f.row.jobs]:[])).size)} careers links</small>
          {!!run.matches.length && <small>{number(run.matches.filter(f=>(minutesSpare(f.drive,p) ?? 0)>=5).length)} with 5+ min to spare both ways</small>}</>
          : <small role="status">{screen?.error || 'Checking both directions…'}</small>}</span>
      </button>
      <button className="dir-icon" aria-label={'Remove home '+zip} onClick={() => remove(zip)}><X/></button>
      {screen?.error && <button className="of-link" onClick={screen.retry}>Retry</button>}
    </div>)}
    {p.homes.length < 2 && <div>
      <form role="search" onSubmit={e => {e.preventDefault(); if (query.trim() && areas[0]) add(areas[0].zip)}}>
        <label className="of-input"><Home size={17}/><input value={query} aria-label="Home city or ZIP" autoComplete="off" maxLength={60}
          onChange={e => setQuery(e.target.value)} placeholder={p.homes.length ? 'Compare a second city or ZIP' : 'City, neighborhood or ZIP'}/></label>
      </form>
      {!!query.trim() && <div className="of-suggestions">{areas.slice(0,12).map(r =>
        <button key={r.zip} onClick={() => add(r.zip)}>{r.name} · {r.zip}<Plus size={16}/></button>)}
        {!areas.length && <p>Choose a different local ZIP or nearby city. Home addresses aren’t used.</p>}</div>}
    </div>}
    {a?.run && b?.run && <div className="of-insight"><span role="status">{delta ?
      <><strong>{index.byZip.get(delta > 0 ? a.zip : b.zip)?.name} ({delta > 0 ? a.zip : b.zip})</strong> puts {number(Math.abs(delta))} more {p.rules.some(r => r.mode !== 'avoid') ? 'matching ' : ''}offices in reach.</>
      : 'Both ZIPs put the same number of offices in reach.'} Select a ZIP to use its drives.</span>
      <UniqueOffices zip={a.zip} rows={exclusive(a.run,b.run)}/>
      <UniqueOffices zip={b.zip} rows={exclusive(b.run,a.run)}/>
    </div>}
    {!!p.homes.length && <>
      <h3>Your drive limits</h3>
      <Limit label="Morning to work" value={p.morning} set={morning => change({...p,morning})}/>
      <Limit label="Return home" value={p.evening} set={evening => change({...p,evening})}/>
      {before && selected?.run && <div className="of-insight" role="status">Compared with {previous.morning} out / {previous.evening} back,
        {' '}{number(entered.length)} enter and {number(exited.length)} leave.
        {!!entered.length && <details><summary>Newly reachable offices</summary>
          {entered.map(f => <div key={f.row.id}>{f.row.name} · {f.row.zip}</div>)}</details>}
        {!!exited.length && <details><summary>Now outside the limits</summary>
          {exited.map(f => <div key={f.row.id}>{f.row.name} · {f.row.zip}</div>)}</details>}
      </div>}
      <label className="of-check"><input type="checkbox" checked={p.shorter} onChange={() => change({...p,shorter:!p.shorter})}/>Favor shorter round trips</label>
      <label className="of-check"><input type="checkbox" checked={p.avoidTolls} onChange={() => change({...p,avoidTolls:!p.avoidTolls})}/>Avoid toll roads</label>
      {p.home && <button className="of-link" onClick={() => change({...p,home:''})}>Keep homes but remove commute limits</button>}
    </>}
    <p className="of-fine"><CircleHelp size={16}/>Static Illinois road model. No rush-hour traffic, parking or door-to-road time. Both trips must fit. Missing routes and trips beyond 60 minutes are excluded. ZIP and office pins can be approximate.</p>
    {selected?.screen?.date && <p>Home reference point is {number(selected.screen.snap)} m from its street. Roads from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · {shortDate(selected.screen.date)}.</p>}
  </div>
}

export function PreferenceSheet({editor, p, change, drives}: {editor:Editor; p:Preferences; change:Edit; drives:Screens}) {
  const {index, close, apply} = useFinder()
  const times = drives[p.home]?.times
  const count = useMemo(() => countMatches(index,p,times),[index,p,times])
  const waiting = !!(p.home && !times)
  const invalid = !!p.maxIncome && p.minIncome > p.maxIncome
  const [detail,setDetail] = useState(false)
  useEffect(() => setDetail(false), [editor])
  function reset() {
    if (editor === 'area') change({...p,minIncome:0,maxIncome:0,setting:'all',nearby:false,stronger:false,newOnly:false})
    else if (editor === 'drive') change({...p,home:'',homes:[],morning:defaults.morning,evening:defaults.evening,avoidTolls:false,shorter:false})
    else change({...p,rules:p.rules.filter(r => isPractice(index, r.id) !== (editor === 'practice'))})
  }
  return <Panel title={editors[editor].label} close={close}
    footer={<div className="of-apply">
      {!waiting && !invalid && count.full !== count.any && <small role="status">{number(count.full)} meet all preferences · {number(count.any-count.full)} partial</small>}
      <div><button className="of-link" type="button" onClick={reset}><RotateCcw size={14}/>Clear</button>
      <button className="of-primary" disabled={waiting || invalid} onClick={() => apply(p)}>
        {invalid ? 'Check income range' : waiting ? drives[p.home]?.error ? 'Drive unavailable' : 'Checking drives…' :
          count.any ? 'Show '+number(count.any)+(count.any === 1 ? ' office' : ' offices') : 'See why none match'} <ArrowRight size={16}/>
      </button></div>
    </div>}>
    {editor === 'area' ? <AreaChoices p={p} change={change}/> : editor === 'drive' ? <HomeChoices p={p} change={change} drives={drives}/>
      : <EvidenceChoices p={p} change={change} practice={editor === 'practice'}/>}
    <div className="of-skip"><button className="of-link" onClick={close}>Skip changes</button>
      <button className="of-link" aria-expanded={detail} onClick={() => setDetail(!detail)}>How it works<ChevronRight size={15}/></button>
      {detail && <p>Preferences move offices up. Each must-have is required. Avoid removes known matches only. Each address and suite is counted once per office. Choices stay in this browser.</p>}</div>
  </Panel>
}
