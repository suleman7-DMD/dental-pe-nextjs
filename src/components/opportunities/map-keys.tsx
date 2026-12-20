'use client'

import {Check, ChevronDown, ChevronRight, Layers, ListFilter, MapPin, Search} from 'lucide-react'
import {useMemo, useState} from 'react'
import {normalize} from '@/lib/directory/contact'
import {number} from '@/lib/directory/markets'
import {supplyLegend, themes, themeTitle, type Key, type MapData, type Theme} from '@/lib/opportunities/colors'
import {combinations, requireFacts} from '@/lib/opportunities/quick-searches'
import {Panel} from '../directory/panel'
import {useFinder} from './context'
import styles from './evidence-controls.module.css'

export function Legend({theme, data}: {theme:Theme; data:MapData}) {
  const {index,show,prefs} = useFinder()
  const supply = theme==='supply'
  const swatches = supply ? supplyLegend : data.legend
  const limited = theme!=='hiring' && prefs.matchesOnly
  const detailed = limited || theme==='job' || theme==='support' || theme==='development' || theme.startsWith('fact_')
  return <button className="of-legend" data-detail={!!detailed} title={theme==='hiring'?'Filter Hiring Now':'Map colors and quick searches'} aria-label={theme==='hiring'?'Filter Hiring Now':'Change map colors'} onClick={() => show(theme==='hiring'?'job-filters':'colors')}>
    <span className="of-legend-label">{supply ? 'Residents per office' : themeTitle(theme,index)}
      {theme==='job' && !limited && <span className={styles.action}>Map colors &amp; quick searches</span>}
      {limited && <span className={styles.badge}>· {number(data.dots.features.length)} pins</span>} <ChevronDown size={15}/></span>
    <span className="of-swatches">{swatches.map(k => <span key={k.label}>
      <i style={{background:k.ring?'white':k.color,borderColor:k.color}} className={supply?'is-area':''}/>{k.label}</span>)}
      {!swatches.length && <span>No mapped matches</span>}</span><ChevronDown className="of-swatches-arrow" size={13}/>
  </button>
}

function Swatch({k}:{k:Key}) {
  return <span className="of-key-dot" style={{background:k.ring?'white':k.color,borderColor:k.color}}/>
}

function QuickSearches() {
  const {index,prefs,apply,screens,preview} = useFinder()
  const times = screens[prefs.home]?.times
  const rows = useMemo(()=>combinations(index,prefs,times),[index,prefs,times])
  return <>
    <p>Show matching pins within your filters and drive limits. Edit the chips or save your search. Check Hiring Now for recently verified ads.</p>
    {preview && <p>This ends your temporary {preview.label} preview.</p>}
    {prefs.home && !times && <p>Drive estimates are needed to count offices from {prefs.home}.</p>}
    <div className={styles.list}>{rows.map(({label,detail,next,count})=>
      <button type="button" key={label} disabled={!next || !count} onClick={()=>next && apply(next)}>
        <span className={styles.text}><strong>{label}</strong>
          <small>{!next ? 'Conflicts with one of your exclusions.' : detail}</small></span>
        <span className={styles.total}>{number(count)}<span className="sr-only"> offices</span></span>
        <ChevronRight size={15} aria-hidden/>
      </button>)}</div>
    <p>Counts include offices without pins. Zero means no matching evidence under these filters. Confirm openings directly or check the separate Hiring Now feed.</p>
  </>
}

function BillingOverlap() {
  const {index} = useFinder()
  const ffs = index.rows.filter(r=>r.facts.get('fee_for_service')?.kind==='documented')
  const both = ffs.filter(r=>r.facts.get('network')?.kind==='documented')
  const supported = both.filter(r=>r.facts.get('dso')?.kind==='documented')
  return ffs.length ? <p className={styles.insight}><b>{number(both.length)} of {number(ffs.length)} fee-for-service offices</b> also have network evidence across the {number(index.rows.length)} offices in this directory scope. {both.length>0 && <>{number(supported.length)} of those {number(both.length)} have documented DSO support.</>}</p> : null
}

const aliases:Record<string,string> = {
  fee_for_service:'FFS', local_support:'hidden DSO', multi_dentist:'multi doctor', mentorship:'mentoring',
  partnership_path:'ownership buy in', daily_minimum:'daily guarantee', new_grad:'new graduates',
}

export function ColorSheet({theme, choose, data, openQuick=false}: {theme:Theme;choose:(t:Theme)=>void;data:MapData;openQuick?:boolean}) {
  const {index,prefs,close,journal,apply} = useFinder()
  const [query,set] = useState('')
  const [quick,setQuick] = useState(openQuick)
  const select = (id: Theme) => {choose(id);if(id!=='hiring') close()}
  const options = index.options.filter(o => normalize([o.label,o.id.replaceAll('_',' '),aliases[o.id]].join(' ')).includes(normalize(query)))
  const mapped = data.dots.features.length
  return <Panel title={quick ? 'Quick searches' : 'Color the map'} close={close}>
    <div className="of-edit">
      <div className={styles.tabs} role="group" aria-label="Map tools">
        <button type="button" aria-pressed={!quick} onClick={()=>setQuick(false)}><Layers size={16}/>Map colors</button>
        <button type="button" aria-pressed={quick} onClick={()=>setQuick(true)}><ListFilter size={16}/>Quick searches</button>
      </div>
      {quick ? <QuickSearches/> : <>
        <div className={styles.scope}>
          <label><input type="checkbox" checked={!!prefs.matchesOnly}
            onChange={e=>journal.store({prefs:{...prefs,matchesOnly:e.target.checked}})}/>Matches only</label>
          <small aria-live="polite">{number(mapped)} shown · {number(data.hidden || 0)} hidden</small>
        </div>
        <div className="of-choices">
          {(Object.keys(themes) as (keyof typeof themes)[]).filter(t => t !== 'drive' || prefs.home).map(t =>
            <button key={t} aria-pressed={t === theme} onClick={() => select(t)}>{themes[t]}</button>)}
        </div>
        <h3>{themeTitle(theme,index)}</h3><p>{data.hint}</p>
        {theme === 'supply' && <p>The supply calculation includes every listed office in the ZIP, even if its pin is hidden.</p>}
        <div className="of-stat-list">{data.legend.map(k => <div key={k.label}><span><Swatch k={k}/>{k.label}</span><b>{number(k.count)}</b></div>)}</div>
        <p>One color per office, using the first applicable category above. Pins can overlap. {number(data.approx)} positions are estimates. {number(data.missing)} offices have no reliable pin.</p>
        {['payment','support','fact_fee_for_service','fact_network'].includes(theme) && <BillingOverlap/>}
        <h3>Highlight one characteristic</h3>
        <p>Tap a name to preview it, including related leads. Require adds a documented filter and shows only matching pins.</p>
        <label className="of-input"><Search size={15}/><input type="search" placeholder="Mentorship, support, fees or plans" value={query} onChange={e=>set(e.target.value)} aria-label="Find map color option"/></label>
        {options.map(o => {
          const next = requireFacts(prefs,[o.id])
          const counts = index.counts.get(o.id)
          return <div key={o.id} className={styles.line}>
            <button className="of-result-line" onClick={() => select('fact_'+o.id as Theme)}>
              {theme === 'fact_'+o.id ? <Check size={16}/> : <MapPin size={16}/>}<span>{o.label}
                <small>{number(counts?.documented)} documented · {number(counts?.lead)} leads</small></span></button>
            {!!counts?.documented && next && <button className={styles.require} type="button" aria-label={'Require '+o.label} onClick={()=>apply(next)}>Require</button>}
          </div>
        })}
        {!options.length && <p>No matching color option.</p>}
      </>}
    </div>
  </Panel>
}
