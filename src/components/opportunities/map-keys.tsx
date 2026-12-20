'use client'

import {Check, ChevronDown, MapPin, Search} from 'lucide-react'
import {useState} from 'react'
import {normalize} from '@/lib/directory/contact'
import {number} from '@/lib/directory/markets'
import {supplyLegend, themes, themeTitle, type Key, type MapData, type Theme} from '@/lib/opportunities/colors'
import {Panel} from '../directory/panel'
import {useFinder} from './context'

export function Legend({theme, data}: {theme:Theme; data:MapData}) {
  const {index,show} = useFinder()
  const supply = theme==='supply'
  const swatches = supply ? supplyLegend : data.legend
  return <button className="of-legend" data-detail={theme.startsWith('fact_')} aria-label={theme==='hiring'?'Filter Hiring Now':'Change map colors'} onClick={() => show(theme==='hiring'?'job-filters':'colors')}>
    <span className="of-legend-label">{supply ? 'Residents per office' : themeTitle(theme,index)} <ChevronDown size={15}/></span>
    <span className="of-swatches">{swatches.map(k => <span key={k.label}>
      <i style={{background:k.ring?'white':k.color,borderColor:k.color}} className={supply?'is-area':''}/>{k.label}</span>)}</span><ChevronDown className="of-swatches-arrow" size={13}/>
  </button>
}

function Swatch({k}:{k:Key}) {
  return <span className="of-key-dot" style={{background:k.ring?'white':k.color,borderColor:k.color}}/>
}

export function ColorSheet({theme, choose, data}: {theme:Theme;choose:(t:Theme)=>void;data:MapData}) {
  const {index,prefs,close} = useFinder()
  const [query,set] = useState('')
  const select = (id: Theme) => {choose(id);if(id!=='hiring') close()}
  const options = index.options.filter(o => normalize(o.label).includes(normalize(query)))
  return <Panel title="Color the map" close={close}>
    <div className="of-edit">
      <div className="of-choices">
        {(Object.keys(themes) as (keyof typeof themes)[]).filter(t => t !== 'drive' || prefs.home).map(t =>
          <button key={t} aria-pressed={t === theme} onClick={() => select(t)}>{themes[t]}</button>)}
      </div>
      <h3>{themeTitle(theme,index)}</h3><p>{data.hint}</p>
      {theme === 'supply' && <p>Residents per listed office. The supply calculation always includes every listed office in the ZIP.</p>}
      <div className="of-stat-list">{data.legend.map(k => <div key={k.label}><span><Swatch k={k}/>{k.label}</span><b>{number(k.count)}</b></div>)}</div>
      <p>One color per office, using the first applicable category above. Pins can overlap. {number(data.approx)} positions are estimates. {number(data.missing)} offices have no reliable pin.</p>
      <h3>Highlight one characteristic</h3>
      <p>Preview matching areas and offices for one item below. Your preferences stay the same until you choose to keep it.</p>
      <label className="of-input"><Search size={15}/><input type="search" placeholder="Practice type, payment or plan" value={query} onChange={e=>set(e.target.value)} aria-label="Find map color option"/></label>
      {options.map(o => <button key={o.id} className="of-result-line" onClick={() => select('fact_'+o.id as Theme)}>
        {theme === 'fact_'+o.id ? <Check size={16}/> : <MapPin size={16}/>}<span>{o.label}
          <small>{number(index.counts.get(o.id)?.documented)} documented · {number(index.counts.get(o.id)?.lead)} leads</small></span></button>)}
      {!options.length && <p>No matching color option.</p>}
    </div>
  </Panel>
}
