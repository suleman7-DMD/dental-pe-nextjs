'use client'

import {ArrowUpRight, Bookmark, CarFront, Check, ChevronRight, ExternalLink, MapPin, Phone, TriangleAlert} from 'lucide-react'
import {minutesSpare, previewRules, type Fit, type Preferences} from '@/lib/opportunities/recommend'
import type {Prospect} from '@/lib/opportunities/evidence'
import {roleFilters} from '@/lib/opportunities/roles'
import type {RoadPair} from '@/lib/maps/commute'
import {estimated, geoLabel, officeLink, shortDate} from '@/lib/directory/edition'
import {safeWebsite} from '@/lib/directory/contact'
import {stages} from '@/lib/directory/shortlist'
import {useFinder} from './context'
import {JobBadge,useOfficeJobs} from '../jobs/feed'
import {sameAd} from '@/lib/jobs/corroboration'
import {sourceLink} from '@/lib/jobs/public'
import {schedules,titles} from '@/lib/jobs/facts'

export function driveLabel(pair: RoadPair | undefined, horizon=60) {
  if (!pair) return 'No road estimate'
  if (pair[0] == null || pair[1] == null) return 'No round trip within '+horizon+' min each way'
  if (!pair[0] && !pair[1]) return 'Same road junction'
  return Math.ceil(pair[0] / 60) + ' min out · ' + Math.ceil(pair[1] / 60) + ' back'
}
const roleKeys = ['dentist_role', ...roleFilters.map(([id])=>id)]
function leadLabel(f: Fit, job:boolean) {
  const role = job && f.row.roleInfo
  const facts = f.hits.filter(h=>!role || !roleKeys.some(id=>f.row.facts.get(id)===h))
  const text = facts.map(h => (h.kind === 'lead' ? 'Lead · ' : '') + h.label +
    (h.scope === 'practice' && h.label !== 'Careers page' ? ' (practice-wide)' : ''))
  if (role) text.push(role.headline)
  return [...new Set(text)].join(' · ')
}

export function officeReason(f: Fit, p: Preferences) {
  const {row} = f
  if (f.excluded) return f.excluded
  if (f.hits.length) return leadLabel(f,p.goal==='job') + (f.all ? '' : ' · Partial match')
  if (!f.all) return 'Preferences unconfirmed'
  if (p.goal === 'scout') {
    if (row.signals.has('transition')) return 'Practice transition mentioned'
    if (row.signals.has('opened')) return 'Opening history available'
    if (row.signals.has('moved')) return 'Relocation history available'
    if (row.facts.has('operatories')) return 'Treatment rooms mentioned'
    if (row.facts.has('workload')) return 'Workload mentioned'
    const policy = row.office.profile?.notes?.find(n => n.kind === 'payment')
    if (policy) return 'Published billing policy' + (policy.scope === 'practice' ? ' (practice-wide)' : '')
  } else if (row.roleInfo) return row.roleInfo.headline
  const names = row.names >= 2 ? row.names + ' names on office page' : ''
  if (row.jobs && p.goal === 'job') return (row.work && /hygienist/i.test(row.work.text) ? 'Hygienist role mentioned' : 'Careers page') + (names ? ' · '+names : '')
  if (names) return names
  if (row.office.profile?.resources?.links.team) return 'Team page to review'
  if (row.signals.has('payment')) return 'Payment policy available'
  return row.office.proof?.grade === 'direct' ? 'Website matches this contact' : row.strong ? 'Individually reviewed' : 'Records match · Call to confirm'
}

export function nextStep(f: Fit, p: Preferences) {
  const {row} = f
  const link = safeWebsite(row.office.website)
  const phone = row.office.phone && 'tel:'+row.office.phone.replace(/\D/g,'')
  if (p.goal === 'job' && f.role && row.work?.link) return {url:row.work.link, text:row.roleInfo?.file || row.roleInfo?.requirements ? 'How to apply' : 'Check role'}
  if (p.goal === 'job' && row.jobs) return {url:row.jobs, text:'Check careers'}
  const source = f.hits.find(h => h.url && h.kind === 'documented')
  if (source?.url) return {url:source.url, text:'See evidence'}
  const capacity = row.facts.get('operatories') || row.facts.get('workload')
  if (p.goal === 'scout' && capacity?.url) return {url:capacity.url,text:'Check capacity'}
  const policy = row.office.profile?.notes?.find(n => n.kind === 'payment')
  if (p.goal === 'scout' && policy) return {url:policy.link, text:'Check fees'}
  if (p.goal === 'job' && row.office.profile?.resources?.links.team) return {url:row.office.profile.resources.links.team, text:'Meet the team'}
  if (link) return {url:link, text:'Visit website'}
  if (phone) return {url:phone,text:'Call office'}
  return null
}

export function OfficeRow({fit:f, primary=false, showCity=false, showRole=false}: {fit:Fit; primary?:boolean; showCity?:boolean; showRole?:boolean}) {
  const {prefs,book,open,setHover,hover,notify,board,preview} = useFinder()
  const {row} = f
  const featured=prefs.goal==='job' && board.featured && !showRole && !preview && f.eligible
    ? board.results.offices.get(row.id)?.[0]:undefined
  const ad=featured?.ad
  const source=ad?.sources.find(s=>s.current)
  const link=source && sourceLink(source,row.office)
  const saved = ad?!!book.jobs[row.id]?.ids.includes(ad.id):book.ids.has(row.id)
  const stage = book.stages[row.id]
  const action = link?.href?{url:link.href,text:link.label}:nextStep(f, prefs)
  const role = prefs.goal === 'job' && !f.excluded && row.roleInfo
  const spare = minutesSpare(f.drive,prefs)
  const calling = action?.url.startsWith('tel:')
  return <article className="of-office" data-key={row.id} data-primary={primary} data-hover={hover === row.id}
    onMouseEnter={() => setHover(row.id)} onMouseLeave={() => setHover('')}
    onFocus={() => setHover(row.id)} onBlur={() => setHover('')}>
    <div className="of-office-head">
      <div>
        <a href={officeLink(row.office)} className="of-name" onClick={e => {
          if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {e.preventDefault();open(row.id,ad?.id)}
        }}>{row.name}</a>
        {prefs.goal==='job' && <JobBadge id={row.id} job={ad?.id}/>}
        {(primary || showCity) && <p className="of-address">{row.office.address}{showCity && ' · '+row.office.city+' '+row.zip}</p>}
        {saved && stage && stage!=='interested' && <p className="of-status">{stages[stage]}</p>}
      </div>
      <button className="of-save" aria-label={(saved ? 'Unsave ' : 'Save ') + row.name} title={saved ? 'Remove from saved' : ad?'Save this ad and office':'Save office'}
        disabled={!book.loaded} aria-pressed={saved} onClick={() => {
          book.toggle(row.id,ad?.id)
          notify(saved ? ad?'Removed saved ad':'Removed from saved offices' : row.name + ' saved')
        }}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'}/>{primary && <span>{saved ? 'Saved' : 'Save'}</span>}</button>
    </div>
    <div className="of-reason" data-good={!f.excluded && (!!ad || (prefs.goal === 'job' && f.role) || !!f.hits.length)}
      data-fit={f.hits.length ? !f.all ? 'partial' : f.exact === f.hits.length ? 'documented' : 'lead' : undefined}>
      <span>{ad && !f.hits.length?[titles[ad.title],schedules[ad.schedule],ad.requisition].filter(Boolean).join(' · '):officeReason(f,prefs)}</span>
      {f.drive !== undefined && <span className="of-drive"><CarFront size={14}/>{driveLabel(f.drive)}</span>}
    </div>
    {role && showRole && <p className="of-job-note">{role.source.text}</p>}
    {ad && primary && ad.lastVerified && <time className="of-role-date" dateTime={ad.lastVerified}>Ad checked {shortDate(ad.lastVerified)}</time>}
    {!ad && role && primary && <time className="of-role-date" dateTime={role.source.date}>Checked {shortDate(role.source.date)}</time>}
    {spare != null && spare>=0 && spare<5 && <p className="of-caution"><TriangleAlert size={14}/>Under 5 min to spare on at least one drive, before traffic.</p>}
    {row.contact && <p className="of-caution"><TriangleAlert size={14}/>Confirm contact details before visiting.</p>}
    {primary && <div className="of-office-actions">
      {action && <a className="of-next" href={action.url} target={calling ? undefined : '_blank'} rel="noreferrer">
        {calling && <Phone size={14}/>}{action.text}{!calling && <ArrowUpRight size={15}/>}</a>}
      <button className="of-link" onClick={() => open(row.id,ad?.id)}>{ad?'Job details':'Office details'} <ChevronRight size={15}/></button>
    </div>}
  </article>
}

function followUp(f: Fit, prefs: Preferences) {
  if (prefs.goal === 'scout') return 'Compare services, fees and appointment access with nearby offices. No sale or financial performance is implied.'
  if (f.row.contact?.tags.includes('confirm_branch')) return 'Does this branch currently offer general dentistry? Ask for the local contact before discussing a role.'
  if (f.row.contact) return 'Confirm the current office and entrance before discussing a role.'
  if (f.row.roleInfo?.mismatch) return 'Which office and suite is this position for? Confirm that the posting is still active before planning a visit.'
  if (f.row.roleInfo?.file || f.row.roleInfo?.requirements) return 'Are you recruiting a dentist for this office now, or collecting applications for later?'
  const wants = (id:string) => prefs.rules.some(r=>r.id===id && r.mode!=='avoid') && f.row.facts.has(id)
  if (wants('mentorship') || wants('new_grad')) return 'Could a 2027 graduate start here? Which dentist would work alongside me, how often would we review cases, and is that time protected?'
  if (wants('partnership_path')) return 'Is buy-in available at this office? What are the eligibility period, valuation method and decision rights?'
  if (wants('daily_minimum')) return 'How long does the daily minimum last? Is it a recoverable draw, and which lab fees or adjustments come out first?'
  if (wants('fee_for_service') && wants('network')) return 'Which plans would I join, and would my compensation use full fees, adjusted production or collections?'
  if (wants('equipment') || wants('workload')) return 'How many patients and assistants would I have on a typical day? Which rooms and imaging equipment are available to associates?'
  if (wants('local_support') || wants('dso')) return 'Who employs the associate, who supports the office, and who decides treatment plans, scheduling and lab selection?'
  if (f.row.roleInfo?.experience) return 'Is the '+f.row.roleInfo.kind+' position still available here? Is the experience requirement firm, and what schedule would I work?'
  if (f.role) return 'Is the dentist role still available at this location, and which days would I work here?'
  if (f.row.facts.get('fqhc')?.kind==='documented') return 'Who handles dentist hiring for this site, and what is the split between adult and pediatric visits?'
  if (prefs.rules.some(r => r.mode !== 'avoid' && r.id.startsWith('plan_'))) return 'Which product and dentist does the network agreement cover at this location?'
  if (prefs.rules.some(r => r.mode !== 'avoid' && r.id === 'independent')) return 'Who owns the practice and who handles nonclinical operations? Are you considering an associate?'
  return 'Are you considering an associate at this location, and who should I send my CV to?'
}

export function FitSummary({row}: {row:Prospect}) {
  const {index,prefs,search,screens,preview,planner,investigate} = useFinder()
  const {current,pairs}=useOfficeJobs(row.id)
  const checks = preview && !prefs.rules.some(r=>r.id===preview.id) ? previewRules(prefs,preview.id) : prefs
  const fit = search.byId.get(row.id)
  if (!fit) return null
  const step = nextStep(fit,prefs)
  // One ad can support multiple requirements. Keep its wording and source
  // together without joining evidence of different scope or certainty.
  const groups = new Map<string,{id:string; labels:string[]}>()
  for (const r of checks.rules) {
    const m = row.facts.get(r.id)
    const key = m?.url ? JSON.stringify([m.kind,m.scope,m.detail,m.url,m.date]) : r.id
    const group = groups.get(key) || {id:r.id,labels:[]}
    group.labels.push(index.byOption.get(r.id)?.label || 'Plan unavailable')
    groups.set(key,group)
  }
  const cited = (url:string, detail?:string) => checks.rules.some(r=>{
    const m=row.facts.get(r.id)
    return m?.url===url && (detail===undefined || m.detail===detail)
  })
  const sameJob = row.work && pairs.some(p=>sameAd(row.work!,p.listing.ad))
  return <section className="dir-section of-fit">
    <h3>{prefs.goal === 'job' ? 'What to ask' : 'What to investigate'}</h3>
    <p>{current.length && prefs.goal==='job' ?
      'Is this role still open at this location? Could I start in summer 2027, and who would mentor me on my scheduled days?':followUp(fit,checks)}</p>
    {row.point&&<div className="of-study-actions">
      <button className="of-link" onClick={()=>investigate(row.id,'study')}><MapPin size={14}/>Area guide</button>
      <button className="of-link" onClick={()=>investigate(row.id,'drive')}><CarFront size={15}/>Drive to office</button>
      {planner.travel&&<small>From your pin · {driveLabel(planner.travel.times.get(row.id),planner.horizon)} · No traffic</small>}
    </div>}
    {fit.excluded && <p className="of-caution">{fit.excluded}</p>}
    {row.work && !sameJob && !cited(row.work.link,row.work.text) && <p>{row.work.text}</p>}
    {step && !step.url.startsWith('tel:') && !sameJob && !cited(step.url) && <a className="of-link" target="_blank" rel="noreferrer" href={step.url}>
      {step.text}{prefs.goal==='job' && fit.role && row.work ? ' · Checked ' + shortDate(row.work.date) : ''}<ArrowUpRight size={15}/>
    </a>}
    {prefs.home && prefs.homes.map(zip => {
      const pair = screens[zip]?.times?.get(row.id)
      return <div key={zip} className="of-fit-item"><b><CarFront size={16}/> From {zip}</b>
        <p>{screens[zip]?.error || (!screens[zip]?.times ? 'Checking drives…' : driveLabel(pair))}</p>
        {pair && <small>Static model without traffic. Up to {pair[2]} m between a pin and its road.</small>}
      </div>
    })}
    {[...groups.values()].map(r => {
      const match = row.facts.get(r.id)
      const excluded = row.facts.get('excluded_'+r.id)
      return <div className="of-fit-item" key={r.id}>
        <b>{match?.kind === 'documented' && <Check size={15}/>}{r.labels.join(' · ')}</b>
        {match ? <>
          <p>{match.kind === 'lead' && <strong>Lead only. </strong>}{match.scope === 'practice' && 'Practice-wide. '}{match.detail}</p>
          {match.url && <a className="of-link" href={match.url} target="_blank" rel="noreferrer">Source{match.date && ' · '+shortDate(match.date)}<ExternalLink size={13}/></a>}
        </> : excluded ? <p>Office reports this product is out of network. <a className="of-link" href={excluded.url} target="_blank" rel="noreferrer">Source · {shortDate(excluded.date)}<ExternalLink size={13}/></a></p>
          : <p>Unknown for this office. Check directly.</p>}
      </div>
    })}
    {(estimated(row.office) || row.sharedBuilding > 1) && <div className="of-caution"><MapPin size={15}/>
      <span>{estimated(row.office) && geoLabel(row.office)+'. '}{row.sharedBuilding > 1 && row.sharedBuilding+' offices share this building. Check the suite.'}</span></div>}
  </section>
}
