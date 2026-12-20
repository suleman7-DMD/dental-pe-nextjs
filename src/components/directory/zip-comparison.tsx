'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronsUpDown, CircleHelp, Download, MapPin, Plus, Search, X } from 'lucide-react'
import { downloadCsv, matches, normalize, tokens } from '@/lib/directory/explore'
import { POSTAL } from '@/lib/directory/edition'
import { byMarket, dollars, income, marketCsv, metric, number, type Column, type Market } from '@/lib/directory/markets'
import { MarketSources } from './live-summary'
import { update } from './navigation'

type Action = (zip:string,map:boolean)=>void
function Margin({n,money=false}: {n?:number;money?:boolean}) {
  return n == null ? null : <small>±{money ? dollars(n) : number(n)}</small>
}
function Comparison({chosen,toggle,go}:{chosen:Market[];toggle:(zip:string)=>void;go:Action}) {
  return <section className="dir-comparison" aria-label="Selected ZIPs">
    <div className="dir-section-title">
      <h2>Compare {chosen.length} of 4 ZIPs</h2>
      <button className="dir-plain" onClick={() => update({compare:null})}>Clear comparison</button>
    </div>
    <div className="dir-comparison-grid">
      {chosen.map(m => <article key={m.zip}>
        <div className="dir-section-title"><strong>{m.zip} <span>{m.city}</span></strong>
          <button className="dir-icon" aria-label={'Remove '+m.zip} onClick={() => toggle(m.zip)}><X/></button>
        </div>
        <dl>
          <dt>Listed offices</dt><dd>{number(m.offices)}</dd>
          <dt>Website matches</dt><dd>{number(m.direct)}</dd>
          <dt>With notes</dt><dd>{number(m.withNotes)}</dd>
          <dt>Residents / office</dt><dd>{number(m.residents)}</dd>
          <dt>Residents</dt><dd>{number(m.population)}</dd>
          <dt>Median income</dt><dd>{income(m)}</dd>
          <dt>Dental employers</dt><dd>{number(m.dentalEstablishments)}</dd>
        </dl>
        <div className="dir-actions"><button className="dir-plain" onClick={() => go(m.zip,false)}>View list</button>
          <button className="dir-plain" onClick={() => go(m.zip,true)}><MapPin/>Map</button></div>
      </article>)}
    </div>
  </section>
}

export function ZipComparison({markets,chosen,go,query,nearby,date}:{
  markets:Market[];chosen:Market[];go:Action;query:string;nearby:boolean;date:string
}) {
  const [sort,set] = useState<{key:Column;desc:boolean}>({key:'offices',desc:true})
  const [column,choose] = useState<Column>('residents')
  const [help,explain] = useState(false)
  const [zero,showZero] = useState(false)
  const terms=tokens(query)
  const rows = markets.filter(m => (!zero||!m.offices) && matches(normalize(m.zip+' '+m.city),terms))
    .sort(byMarket(sort.key,sort.desc))
  const zipList=chosen.map(m => m.zip)
  function toggle(zip:string) {
    if (zipList.length>=4 && !zipList.includes(zip)) return
    const next = zipList.includes(zip) ? zipList.filter(z => z!==zip) : [...zipList,zip]
    update({compare:next.join(',') || null})
  }
  function heading(key:Column,label:string) {
    const active=key===sort.key
    const Icon = active ? (sort.desc ? ArrowDown : ArrowUp) : ChevronsUpDown
    return <th data-key={key} scope="col" aria-sort={active ? sort.desc ? 'descending':'ascending' : undefined}>
      <button onClick={() => set({key,desc:active ? !sort.desc : key !== 'zip'})} title={metric[key]}>
        <span>{label}</span><Icon/>
      </button>
    </th>
  }
  return <section className="dir-wrap dir-zips">
    <header className="dir-title">
      <div><h1>Compare ZIPs</h1>
        <p>Choose up to four areas to compare local office supply, population and household income.</p>
      </div>
      <button type="button" className="dir-button" disabled={!rows.length} onClick={() => downloadCsv(marketCsv(rows,date),'zip-comparison-'+date)}>
        <Download/>Export <span>CSV</span></button>
    </header>
    {chosen.length > 0 && <Comparison chosen={chosen} toggle={toggle} go={go}/>}
    <div className="dir-zip-controls">
      <label className="dir-input"><Search/><input type="search" value={query} aria-label="Search ZIPs" placeholder="Search by ZIP or city" onChange={e => update({q:e.target.value || null})}/></label>
      <label className="dir-check"><input type="checkbox" checked={zero} onChange={() => showZero(!zero)}/>No listed offices</label>
      <label className="dir-check"><input type="checkbox" checked={nearby} onChange={() => update({
        nearby:nearby?null:'1',compare:chosen.filter(m => !nearby || !m.nearby).map(m => m.zip).join(',') || null,
      })}/>Include nearby</label>
    </div>
    <div className="dir-section-title">
      <strong aria-live="polite">{number(rows.length)} ZIPs</strong>
      <button className="dir-plain" onClick={() => explain(!help)} aria-expanded={help}><CircleHelp/>How to read these numbers</button>
    </div>
    {help && <div className="dir-prose dir-info"><MarketSources/></div>}
    <label className="dir-zip-select">Compare by
      <select value={column} onChange={e => {
        const key = e.target.value as Column
        choose(key)
        if (sort.key!=='zip' && sort.key!=='offices') set({key,desc:sort.desc})
      }}>
        <option value="residents">Residents per office</option><option value="population">Population</option>
        <option value="income">Median household income</option><option value="dentalEstablishments">Dental employers</option>
      </select>
    </label>
    <div className="dir-zip-table" data-metric={column} tabIndex={0} aria-label="ZIP metrics" role="region">
      <table>
        <thead><tr>
          <th><span className="sr-only">Compare</span></th>
          {heading('zip','ZIP / Area')}{heading('offices','Offices')}{heading('residents','Residents / office')}
          {heading('population','Residents')}{heading('income','Median income')}{heading('dentalEstablishments','Dental employers')}
          <th><span className="sr-only">Map</span></th>
        </tr></thead>
        <tbody>{rows.map(m => {
          const active=zipList.includes(m.zip)
          return <tr key={m.zip} className={active ? 'selected' : ''}>
            <td><button className="dir-icon" aria-label={'Compare '+m.zip} aria-pressed={active}
              disabled={!active && chosen.length>=4} title="Select to compare" onClick={() => toggle(m.zip)}>{active ? <Check/> : <Plus/>}</button></td>
            <th scope="row"><button onClick={() => go(m.zip,false)}><b>{m.zip}</b> <span>{m.city}</span>
              {m.postal && <small>{POSTAL[m.postal]}</small>}{m.nearby && <small>Nearby</small>}</button></th>
            <td><button className="dir-plain" aria-label={'List offices in '+m.zip} onClick={() => go(m.zip,false)}>{number(m.offices)}</button></td>
            <td>{number(m.residents)}<Margin n={m.residentMargin}/></td>
            <td>{number(m.population)}<Margin n={m.populationMargin}/></td>
            <td>{income(m)}<Margin n={m.incomeMargin} money/></td>
            <td>{number(m.dentalEstablishments)}</td>
            <td><button type="button" aria-label={'Map '+m.zip} title="See area on the map" className="dir-icon" onClick={() => go(m.zip,true)}><MapPin/></button></td>
          </tr>
        })}</tbody>
      </table>
    </div>
    {!rows.length && <div className="dir-empty"><h2>No matching ZIPs</h2>
      <button className="dir-plain" onClick={() => {update({q:null});showZero(false)}}>Clear search</button></div>}
    <p className="dir-help">2020–24 ACS estimates with 90% margins of error · 2023 dental employers include specialists. Office counts depend on coverage. A high ratio alone cannot establish unmet demand.</p>
  </section>
}
