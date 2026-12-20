'use client'

import { useMemo, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { accepts, toggleChoice, type Facet, type SearchRecord, type Selection } from '@/lib/directory/filters'
import { number } from '@/lib/directory/markets'
import { Panel } from './panel'

export interface Filters {
  zip:string
  city:string
  selection:Selection
  nearby:boolean
}
export const empty:Filters = {zip:'',city:'',selection:{},nearby:false}

function AreaPicker({cities,zips,value,change}:{
  cities:string[]; zips: {zip:string;city:string;nearby?:boolean}[]
  value:Filters; change:(f:Filters)=>void
}) {
  const [query,set] = useState('')
  const choices = useMemo(() => {
    const q = query.trim().toLowerCase()
    const items = [
      ...cities.map(city => ({label:city,city,zip:'',nearby:false})),
      ...zips.map(({zip,city,nearby}) => ({label:zip+' · '+city,city:'',zip,nearby})),
    ]
    return items.filter(m => m.label.toLowerCase().includes(q))
  },[cities,zips,query])
  return <div className="dir-area">
    <label className="dir-input"><Search/><input value={query} aria-label="Search cities and ZIPs" placeholder="City or ZIP code" onChange={e => set(e.target.value)} /></label>
    <div className="dir-area-choices" role="group" aria-label="Select an area">
      <button aria-pressed={!value.zip && !value.city} onClick={() => change({...value,city:'',zip:''})}>All areas{!value.zip && !value.city && <Check/>}</button>
      {choices.map(c => {
        const active = c.city === value.city && c.zip === value.zip
        return <button key={c.label} type="button" aria-pressed={active} onClick={() => change({...value,city:c.city,zip:c.zip,nearby:value.nearby || !!c.nearby})}>
          {c.label}{c.nearby && ' · Nearby'}{active && <Check/>}
        </button>
      })}
      {!choices.length && <p>No matching area.</p>}
    </div>
  </div>
}

export function FilterPanel({initial,groups,entries,zips,start,near,close,apply}:{
  initial:Filters; groups:Facet[]; entries:SearchRecord[]; start:string
  zips:{zip:string;city:string;nearby?:boolean}[]; near:Set<string>; close:()=>void; apply:(value:Filters)=>void
}) {
  const [draft,set] = useState(initial)
  const [open,expand] = useState(start)
  const toggle = (key:string) => expand(open === key ? '' : key)
  const cities = useMemo(() => [...new Set(entries.map(e => e.office.city).filter((s):s is string => !!s))].sort(),[entries])
  const scope = useMemo(() => entries.filter(({office}) => {
    if (!draft.nearby && near.has(office.zip || '')) return false
    return (!draft.zip || draft.zip === office.zip) && (!draft.city || draft.city === office.city)
  }),[draft.city,draft.zip,draft.nearby,entries,near])
  const termSets = Object.entries(draft.selection)
  const count = scope.filter(r => accepts(r,termSets.map(([,s]) => s))).length
  const matching = scope.filter(r => accepts(r,termSets.filter(([k]) => k !== open).map(([,s]) => s)))
  const update = (key:string,id:string) => set({...draft, selection:toggleChoice(draft.selection,key,id)})
  const sections = start && start !== 'area' ? [...groups].sort((a,b) => Number(b.key === start)-Number(a.key === start)) : groups
  return <Panel title="Filters" close={close} small footer={<>
      <button type="button" className="dir-plain" onClick={() => set(empty)}>Reset filters</button>
      <button type="button" className="dir-button strong" onClick={() => apply(draft)}>Show {number(count)} {count===1 ? 'office' : 'offices'}</button>
    </>}>
    <div className="dir-filters">
      <div className="dir-filter-group">
        <button className="dir-expand" aria-expanded={open==='area'} onClick={() => toggle('area')}>Area <b>{draft.zip || draft.city || 'All areas'}</b><ChevronDown/></button>
        {open === 'area' && <AreaPicker value={draft} change={set} cities={cities} zips={zips}/>}
        <label className="dir-check"><input type="checkbox" checked={draft.nearby} onChange={() =>
          set({...draft,nearby:!draft.nearby,zip:draft.nearby && near.has(draft.zip) ? '' : draft.zip})}/>
          Include {near.size} nearby ZIPs</label>
      </div>
      <p className="dir-help">Match any choice within a section and all selected sections. Missing information stays unknown.</p>
      {sections.filter(g => g.options.length).map(({key,label,hint,options}) => {
        const values = draft.selection[key] || []
        return <section className="dir-filter-group" key={key}>
          <button className="dir-expand" aria-expanded={open===key} onClick={() => toggle(key)}>{label}
            {values.length > 0 && <span className="dir-count">{values.length}</span>}<ChevronDown/></button>
          {open === key ? <div className="dir-filter-options">
            {hint && <p className="dir-help">{hint}</p>}
            {options.map(({id,label}) => {
              const n = matching.filter(r => r.signals.has(id)).length
              return <label className="dir-check" key={id}>
                <input type="checkbox" checked={values.includes(id)} onChange={() => update(key,id)}/>
                {label} <span>{number(n)}</span>
              </label>
            })}
          </div> : !!values.length && <div className="dir-chips">
            {options.filter(o => values.includes(o.id)).map(o =>
              <button key={o.id} className="dir-chip" onClick={() => update(key,o.id)}>{o.label}<X/></button>)}
          </div>}
        </section>
      })}
    </div>
  </Panel>
}
