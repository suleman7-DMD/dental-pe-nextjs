'use client'

import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronRight, Clipboard, Globe2, MapPin, Navigation, Phone, UsersRound } from 'lucide-react'
import { displayName } from '@/lib/census/display-name'
import { GRADE, SOURCE, directions, geoLabel, officeLink, shortDate, type EvidenceSource } from '@/lib/directory/edition'
import { building, safeWebsite } from '@/lib/directory/explore'
import type { LiveOffice } from '@/lib/directory/live-directory'
import {
  PLAN_TYPES, RESOURCE, TOPICS, planEvidence, type Profile, type PlanIndex, type ProfileNote, type Resource,
} from '@/lib/directory/profiles'
import { NOTE_KEY, type Shortlist } from '@/lib/directory/shortlist'
import { number, type Market } from '@/lib/directory/markets'
import {OfficeHiring} from '../jobs/evidence'
import {useOfficeJobs} from '../jobs/feed'
import {sameAd} from '@/lib/jobs/corroboration'
import { EvidenceBadge } from './live-summary'
import { Panel } from './panel'
import { BookmarkButton, StagePicker } from './office-list'

function LocalNotes({id}:{id:string}) {
  const [note,set] = useState(() => {
    try { return localStorage.getItem(NOTE_KEY+id) || '' } catch { return '' }
  })
  const [error,failed] = useState(false)
  return <label className="dir-local">
    <strong>My notes</strong>
    <textarea rows={3} maxLength={2500} placeholder="Questions to ask or a reminder to follow up…" value={note}
      onChange={e => {
        set(e.target.value)
        try {
          if (e.target.value) localStorage.setItem(NOTE_KEY+id,e.target.value)
          else localStorage.removeItem(NOTE_KEY+id)
          failed(false)
        } catch { failed(true) }
      }}/>
    <span className={error ? 'dir-warning' : 'dir-help'}>{error
      ? 'This browser could not save your note.'
      : 'Stored in this browser only. Keep patient information out of notes.'}</span>
  </label>
}

function sourceLink(p:LiveOffice, source:EvidenceSource) {
  if (source === 'iema' && p.proof?.facility) return 'https://public.iema.state.il.us/RadHealthFacilitySearch/Facility?facilityId=' + encodeURIComponent(p.proof.facility)
  if (source === 'nppes' && p.proof?.npi) return 'https://npiregistry.cms.hhs.gov/provider-view/' + encodeURIComponent(p.proof.npi)
  if (source === 'site') return safeWebsite(p.website)
  if (source === 'review') return safeWebsite(p.proof?.links?.[0])
  return null
}

function Sources({office}: {office:LiveOffice}) {
  const proof = office.proof!
  const dates = Object.entries(proof.sources) as [EvidenceSource,string][]
  const links = [...new Set((proof.links ?? []).map(safeWebsite))]
    .filter((link):link is string => Boolean(link) && !dates.some(([s]) => sourceLink(office,s)===link))
  return <details className="dir-section">
    <summary>Evidence for this office</summary>
    <p>{GRADE[proof.grade].description}</p>
    {dates.map(([s,date]) => {
      const link = sourceLink(office,s)
      return <div key={s} className="dir-source">
        {link ? <a href={link} target="_blank" rel="noreferrer">{SOURCE[s]} <ArrowUpRight/></a> : <span>{SOURCE[s]}</span>}
        <time dateTime={date}>{shortDate(date)}</time>
      </div>
    })}
    {links.map(link => <a key={link} className="dir-source" target="_blank" rel="noreferrer" href={link}>{new URL(link).hostname}<ArrowUpRight/></a>)}
    <p className="dir-help">Pin location · {geoLabel(office)}. Dates reflect review or retrieval. Call the office before relying on a listing.</p>
  </details>
}

function Note({note:n}:{note:ProfileNote}) {
  return <article className="dir-note">
    <div className="dir-note-heading">
      <strong>{TOPICS[n.kind]}</strong>
      {n.scope === 'practice' && <span>Practice-wide</span>}
    </div>
    <p>{n.text}</p>
    <div className="dir-cite">
      <a href={n.link} target="_blank" rel="noreferrer">{n.kind === 'facility' ? 'City permit' : n.method ? 'Website summary' : 'Source'}<ArrowUpRight/></a>
      <time dateTime={n.date}>{shortDate(n.date)}</time>
    </div>
  </article>
}

function ProfileNotes({profile,id}: {profile:Profile;id:string}) {
  const {pairs}=useOfficeJobs(id)
  const notes = (profile.notes ?? []).filter(n => n.kind !== 'contact' && !pairs.some(p=>sameAd(n,p.listing.ad)))
  const order = Object.keys(TOPICS)
  notes.sort((a,b) => order.indexOf(a.kind)-order.indexOf(b.kind))
  if (!notes.length && !profile.paymentConflict) return null
  return <section className="dir-section dir-insights">
    {!!notes.length && <div className="dir-section-title"><h3>Practice notes</h3><span className="dir-count">{notes.length}</span></div>}
    {notes.map((n,i) => <Note key={n.kind+i} note={n}/>)}
    {profile.paymentConflict && <p className="dir-warning">Conflicting plan information has been withheld. Call to confirm.</p>}
  </section>
}

function PlanListings({profile,plans}: {profile:Profile;plans:PlanIndex}) {
  const listed = planEvidence(profile,plans)
  if (!listed.length) return null
  return <details className="dir-section">
    <summary>Plan directory matches <span className="dir-count">{listed.length}</span></summary>
    <p>These sources list a dentist at this address and number. Call to check the plan, age limits and availability. Source files can be large.</p>
    {Object.entries(PLAN_TYPES).map(([kind,label]) => {
      const group = listed.filter(n => n.kind === kind)
      return !group.length ? null : <div className="dir-plans" key={kind}>
        <strong>{label}</strong>
        {group.map(p => <div className="dir-source" key={p.product}>
          <a target="_blank" rel="noreferrer" href={p.link}>{p.label}{p.page ? ' · p. '+p.page : p.link.endsWith('.json') ? ' · JSON' : ''}<ArrowUpRight/></a>
          <time dateTime={p.date}>{shortDate(p.date)}</time>
        </div>)}
      </div>
    })}
  </details>
}

function Team({profile}: {profile:Profile}) {
  const {roster,dentists} = profile
  if (!roster && !dentists?.length) return null
  return <section className="dir-section dir-team">
    <h3><UsersRound/> Team evidence</h3>
    {roster && <>
      <p><b>{roster.count} {roster.count === 1 ? 'dentist name' : 'dentist names'}</b> on {roster.scope === 'practice' ? 'a shared practice page across locations' : 'an office page'}.</p>
      <div className="dir-cite"><a href={roster.link} rel="noreferrer" target="_blank">View page <ArrowUpRight/></a><time>{shortDate(roster.date)}</time></div>
    </>}
    {!!dentists?.length && <details className="dir-doctors">
      <summary>{dentists.length} general {dentists.length===1 ? 'dentist' : 'dentists'} listed at this contact</summary>
      <p>Matching phone and address in the federal provider registry and a dental network. The same people may be on the website.</p>
      {dentists.map(id => <a target="_blank" rel="noreferrer" key={id} href={'https://npiregistry.cms.hhs.gov/provider-view/'+id}>NPI {id}<ArrowUpRight/></a>)}
    </details>}
    <p className="dir-help">Names may include visiting dentists or omit staff. Confirm the current team with the office.</p>
  </section>
}

export function OfficeDetail({office,offices,plans,book,open,close,map,market,area,summary,selectedJob}: {
  summary?: ReactNode;selectedJob?:string
  office?:LiveOffice; offices:LiveOffice[]; plans:PlanIndex; book:Shortlist; market?:Market
  open:(id:string)=>void; close:()=>void; map:(office:LiveOffice)=>void; area:(zip:string)=>void
}) {
  const [copied,set] = useState('')
  const id = office?.location_id
  const {pairs}=useOfficeJobs(id || undefined)
  const job=pairs.find(p=>p.listing.ad.id===selectedJob)?.listing.ad.id
  if (!id || !office?.proof) return <Panel title="Office" close={close}>
    <div className="dir-prose">
      <h2>Office unavailable</h2>
      <p>This link has no match in the current edition. Try searching by name or phone.</p>
      <button className="dir-button strong" onClick={close}>Back to results</button>
    </div>
  </Panel>
  const name = displayName(office)
  const address = building(office)
  const neighbors = offices.filter(p => p.location_id!==id && building(p)===address)
  const profile = office.profile
  const caution = profile?.notes?.find(n => n.kind === 'contact')
  const website = safeWebsite(office.website)
  const resources = Object.entries(profile?.resources?.links || {}).filter(([,url]) => url !== website)
  return <Panel title="Office" close={close} heading={<EvidenceBadge grade={office.proof.grade}/>}
    tools={<BookmarkButton book={book} id={id} name={name} job={job} label/>}>
    <div className="dir-detail">
      <section className="dir-section dir-contact">
        <h2>{name}</h2>
        <p>{office.address}<br/>{office.city}, IL {office.zip}</p>
        {caution && <div className="dir-warning">
          <strong>{TOPICS.contact}</strong> · {caution.text}{' '}
          <a className="underline" href={caution.link} target="_blank" rel="noreferrer">Source · {shortDate(caution.date)}</a>
        </div>}
        <div className="dir-actions">
          {office.phone && <a className="dir-button strong" href={'tel:'+office.phone.replace(/\D/g,'')}><Phone/>{office.phone}</a>}
          {website && <a href={website} target="_blank" rel="noreferrer" className="dir-button"><Globe2/>Website</a>}
          <a className="dir-button dir-directions" aria-label="Directions" title="Directions" target="_blank" rel="noreferrer" href={directions(office)}><Navigation/><span>Directions</span></a>
        </div>
        <div className="dir-actions small">
          {!!office.latitude && !!office.longitude && <button className="dir-plain" onClick={() => map(office)}><MapPin/>Show on map</button>}
          <button className="dir-plain" onClick={async () => {
            try { await navigator.clipboard.writeText(window.location.origin+officeLink(office));set('Link copied') }
            catch { set('Copy the link from the address bar') }
          }}>{copied ? <Check/> : <Clipboard/>}{copied || 'Copy link'}</button>
        </div>
      </section>
      <OfficeHiring office={office} book={book} selected={job}/>
      {summary}
      {book.ids.has(id) && <section className="dir-section dir-private">
        <div className="dir-section-title"><h3>Job search</h3><StagePicker book={book} id={id}/></div>
        <LocalNotes id={id}/>
      </section>}
      {!!resources.length && <section className="dir-section">
        <h3>On the practice site</h3>
        <div className="dir-resources">{resources.sort(([a],[b]) => Number(b==='jobs')-Number(a==='jobs')).map(([k,url]) =>
          <a key={k} href={url} target="_blank" rel="noreferrer">{RESOURCE[k as Resource]}<ArrowUpRight/></a>)}</div>
        {profile?.resources?.links.jobs && <p className="dir-help">A careers page can cover several locations. Check for current openings.</p>}
      </section>}
      {profile && <>
        <ProfileNotes profile={profile} id={id}/>
        {!!profile.planStatements?.length && <section className="dir-section">
          <h3>Office statements about specific plans</h3>
          {profile.planStatements.map(f => <article key={f.product} className="dir-note">
            <strong>{Object.values(plans).find(p => p.product === f.product)?.label} · {f.status === 'in_network' ? 'In network' : 'Out of network'}</strong>
            <p>{f.text}</p><div className="dir-cite"><a target="_blank" rel="noreferrer" href={f.link}>Source<ArrowUpRight/></a><time>{shortDate(f.date)}</time></div>
          </article>)}
        </section>}
        <PlanListings profile={profile} plans={plans}/>
        <Team profile={profile}/>
      </>}
      {!!neighbors.length && <details className="dir-section">
        <summary>Other offices here <span className="dir-count">{neighbors.length}</span></summary>
        {neighbors.map(n => <button className="dir-neighbor" key={n.location_id} onClick={() => open(n.location_id!)}>
          <span>{displayName(n)}<small>{n.address}</small></span><ChevronRight/></button>)}
      </details>}
      {market && <button type="button" className="dir-section dir-zip-link" onClick={() => area(market.zip)}>
        <span>Explore {market.zip}<small>{number(market.offices)} listed {market.offices===1?'office':'offices'}{market.residents ? ' · '+number(market.residents)+' residents per office':''}</small></span><ChevronRight/>
      </button>}
      {!book.ids.has(id) && <details className="dir-section">
        <summary>My notes</summary>
        <LocalNotes id={id}/>
      </details>}
      <Sources office={office}/>
    </div>
  </Panel>
}
