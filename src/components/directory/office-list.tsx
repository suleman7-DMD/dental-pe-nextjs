'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, Bookmark, ChevronLeft, ChevronRight, ChevronsUpDown, MapPin, Phone } from 'lucide-react'
import { safeWebsite } from '@/lib/directory/contact'
import { lastEvidence, officeLink, shortDate } from '@/lib/directory/edition'
import { highlights, type Option, type SearchRecord, type SortBy } from '@/lib/directory/filters'
import { stages, type Shortlist, type Stage } from '@/lib/directory/shortlist'
import type { LiveOffice } from '@/lib/directory/live-directory'
import { EvidenceBadge } from './live-summary'
import { JobBadge } from '../jobs/feed'

export function Pagination({page,pages,onChange}: {page:number; pages:number; onChange:(page:number)=>void}) {
  if (pages <= 1) return null
  return <nav aria-label="Result pages" className="dir-pager">
    <button type="button" className="dir-button" disabled={page<=1} onClick={() => onChange(page-1)}><ChevronLeft/>Previous</button>
    <span>Page {page} of {pages}</span>
    <button type="button" className="dir-button" disabled={page>=pages} onClick={() => onChange(page+1)}>Next<ChevronRight/></button>
  </nav>
}

export function BookmarkButton({book,id,name,label,job}: {book:Shortlist; id:string; name:string; label?:boolean;job?:string}) {
  const saved = job?!!book.jobs[id]?.ids.includes(job):book.ids.has(id)
  return <button type="button" disabled={!book.loaded} className={'dir-bookmark '+(label ? 'dir-plain' : 'dir-icon')}
    aria-pressed={saved} aria-label={(saved ? 'Unsave ' : 'Save ')+name} title={saved ? 'Remove from saved' : job?'Save this ad and office':'Save this office'}
    onClick={() => book.toggle(id,job)}><Bookmark fill={saved ? 'currentColor' : 'none'}/>{label && (saved ? 'Saved' : 'Save')}</button>
}

export function StagePicker({book,id}: {book:Shortlist; id:string}) {
  return <select aria-label="Job search status" className="dir-stage" value={book.stages[id] || 'interested'}
    onChange={e => book.stage(id,e.target.value as Stage)}>
    {Object.entries(stages).map(([k,s]) => <option value={k} key={k}>{s}</option>)}
  </select>
}

export function OfficeList({rows,selected,book,open,map,asSaved,sort,reverse,change}:{
  rows:SearchRecord[]; selected:Option[]; book:Shortlist; open:(id:string)=>void; map:(p:LiveOffice)=>void
  asSaved:boolean; sort:SortBy; reverse:boolean; change:(key:SortBy)=>void
}) {
  const [page,setPage] = useState(1)
  const pages = Math.max(1,Math.ceil(rows.length/40)), current = Math.min(page,pages)
  function column(key:SortBy,label:string) {
    const active=sort===key
    const Icon=active ? (reverse ? ArrowDown : ArrowUp) : ChevronsUpDown
    return <button type="button" aria-label={'Sort by '+label} aria-pressed={active} onClick={() => change(key)}>{label}<Icon/></button>
  }
  return <section className="dir-results" aria-label="Offices">
    <div className="dir-row dir-colnames">
      {column('name','Practice')}{column('city','Location')}
      <span>Contact</span>
      {asSaved ? <span>Job search</span> : column('evidence','Evidence')}
      <span className="sr-only">Actions</span>
    </div>
    <ul>
      {rows.slice((current-1)*40,current*40).map(entry => {
        const {office:p,name} = entry
        const id = p.location_id!
        const website = safeWebsite(p.website)
        const features = highlights(entry,selected)
        return <li className="dir-row dir-office" key={id}>
          <div className="dir-name">
            <a href={officeLink(p)} onClick={e => {
              if (e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || e.button !== 0) return
              e.preventDefault();open(id)
            }}>{name}</a>
            <JobBadge id={id}/>
            {!!features.length && <span className="dir-highlights">{features.join(' · ')}</span>}
          </div>
          <div className="dir-address">{p.address}<span>{p.city}, IL {p.zip}</span></div>
          <div className="dir-contacts">
            {p.phone && <a href={'tel:'+p.phone.replace(/\D/g,'')}><Phone/>{p.phone}</a>}
            {website && <a href={website} target="_blank" rel="noreferrer">Website<ArrowUpRight/></a>}
          </div>
          <div className="dir-evidence">
            {asSaved ? <StagePicker book={book} id={id}/> : p.proof && <>
              <EvidenceBadge grade={p.proof.grade}/>
              <span>{shortDate(lastEvidence(p))}</span>
            </>}
          </div>
          <div className="dir-row-actions">
            {p.latitude && p.longitude && <button type="button" aria-label={'Show '+name+' on map'} title="Show on map" className="dir-icon" onClick={() => map(p)}><MapPin/></button>}
            <BookmarkButton book={book} name={name} id={id}/>
          </div>
        </li>
      })}
    </ul>
    <Pagination page={current} pages={pages} onChange={n => {
      setPage(n)
      document.getElementById('workspace')?.scrollTo({top:0,behavior:'instant'})
    }}/>
  </section>
}
