'use client'

import Link from 'next/link'
import { ArrowRight, ExternalLink, RefreshCw } from 'lucide-react'
import { GRADE, GRADES, shortDate, type Grade } from '@/lib/directory/edition'
import type { DirectorySnapshot } from '@/lib/directory/live-directory'
import { number } from '@/lib/directory/markets'
import { Panel } from './panel'

export function EvidenceBadge({grade}: {grade:Grade}) {
  const meta = GRADE[grade]
  return <span className="dir-badge" style={{color:meta.color}} title={meta.description}>
    <i aria-hidden/>{meta.label}
  </span>
}

export function MarketSources() {
  return <>
    <p>Residents and median household income are Census estimates for ZIP Code Tabulation Areas. These boundaries can differ from postal routes. Income is in 2024 dollars. Margins of error use 90% confidence.</p>
    <p>Residents per office uses every listed general practice in the ZIP, even when you filter the map. Its margin reflects population uncertainty only. Missing offices, commuters, office size and patients crossing ZIPs can change the picture.</p>
    <p>The 2023 employer count includes dental offices with payroll, including specialists. A dash marks unavailable data or a ratio with no useful denominator.</p>
    <p>U.S. Census Bureau · 2020–24 ACS <a href="https://data.census.gov/table/ACSDT5Y2024.B01003" target="_blank" rel="noreferrer">population</a> and <a href="https://data.census.gov/table/ACSDT5Y2024.B19013" target="_blank" rel="noreferrer">household income</a> · <a href="https://www2.census.gov/programs-surveys/cbp/datasets/2023/zbp23detail.zip">ZIP Business Patterns (ZIP file)</a> · NAICS 621210</p>
  </>
}

export function About({data,close,review,refresh,refreshing}:{
  data?:DirectorySnapshot; close:()=>void; review:()=>void; refresh:()=>void; refreshing:boolean
}) {
  const core = new Set(data?.zips.filter(z => !z.nearby).map(z => z.zip))
  const offices = data?.visible.filter(o => core.has(o.zip!)) || []
  const covered = new Set(offices.map(p => p.zip))
  const mailing = data?.zips.filter(z => !z.nearby && z.postal && !covered.has(z.zip)).length || 0
  return <Panel title="About the directory" close={close}>
    <div className="dir-prose">
      {data?.edition && <div className="dir-info">
        <strong>Directory edition · {shortDate(data.edition.asOf)}</strong>
        <p>{number(offices.length)} general dental offices across {covered.size} of {core.size} tracked ZIPs. {mailing} of the ZIPs without a listing are special mailing codes. A gap can mean we lack evidence.</p>
        <button type="button" className="dir-plain" disabled={refreshing} onClick={refresh}><RefreshCw className={refreshing ? 'animate-spin' : ''}/>{refreshing ? 'Checking…' : 'Check for updates'}</button>
      </div>}
      <h3>How an office qualifies</h3>
      <p>Each listing represents one location providing general dental care. Multiple dentists can share one practice. Separate offices in a building need distinct evidence. Specialty-only sites and unresolved leads stay off the map.</p>
      {GRADES.map(g => <div key={g}>
        <EvidenceBadge grade={g}/><p>{GRADE[g].description}</p>
      </div>)}
      <details><summary>Insurance, team sizes and jobs</summary>
        <p>Each note cites its source and review date. A practice-wide statement can cover multiple branches. Website summaries are extracted automatically. Plan directories can lag changes in participation. We hide entries that conflict with published payment policies.</p>
        <p>Team counts reflect distinct names on one web page that also matched Illinois dentist records. They can include visiting dentists and omit staff. Career links can lead to general hiring pages. Confirm staffing, openings, benefits and insurance with the office.</p>
      </details>
      <details><summary>How to compare ZIPs</summary><MarketSources/></details>
      <details><summary>Data sources and map credits</summary>
        <p>We use the <a href="https://public.iema.state.il.us/RadHealthFacilitySearch/" target="_blank" rel="noreferrer">Illinois facility registry</a>, <a href="https://download.cms.gov/nppes/NPI_Files.html" target="_blank" rel="noreferrer">CMS NPPES</a>, provider directories, practice websites, business records and individual reviews. Dates indicate publication, retrieval or review.</p>
        <p>Provider matching uses <a href="https://data.illinois.gov/Business-and-Workforce/Professional-Licensing/pzzh-kp68" target="_blank" rel="noreferrer">Illinois IDFPR Professional Licensing</a> under <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL</a>. The directory makes no claim about an individual’s credentials.</p>
        <p>Map locations use Cook, DuPage, Kane and Lake counties, the City of Chicago, Census, <a href="https://openenergyhub.ornl.gov/explore/assets/usa_structures/" target="_blank" rel="noreferrer">ORNL and FEMA USA Structures</a>, the National Address Database and <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noreferrer">Overture Maps Foundation and contributors</a>. An address estimate can differ from the entrance.</p>
        <p>Streets by OpenFreeMap and OpenMapTiles. Street and routing data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> under ODbL.</p>
      </details>
      <h3>Research tools</h3>
      <button className="dir-plain" type="button" onClick={review}>Review potential offices <ArrowRight/></button>
      <Link className="dir-plain" href="/deal-flow" prefetch={false}>National deal archive <ExternalLink/></Link>
    </div>
  </Panel>
}
