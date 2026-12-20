import type {LiveOffice} from '../directory/live-directory'
import type {ProfileNote} from '../directory/profiles'
import {adSource} from '../directory/daily-jobs'
import {sloop,type Ad,type Activity,type Listing} from './public'
import {terms} from './facts'

// A work note may describe another role at the same street or a standing
// invitation. Require a single office-scoped ad and the same public source.
export function sameAd(n:ProfileNote,a:Ad) {
  if(n.scope!=='office' || n.kind!=='work' || !n.tags.includes('dentist_role')) return false
  return a.sources.some(s=>{
    const direct=adSource(s.key)?.[1]
    if(direct && direct.replace(/\/$/,'')===n.link.replace(/\/$/,'')) return true
    try {
      const u=new URL(n.link)
      if(u.protocol!=='https:') return false
      if(s.key.startsWith('aspen-')) return u.hostname==='careers.aspendental.com' && u.pathname.split('/').includes(s.key.slice(6))
      if(s.key.startsWith('hireology-')) return u.hostname==='careers.hireology.com' && u.pathname.split('/').includes(s.key.slice(10))
      if(s.key.startsWith('indeed-')) return /^(www\.)?indeed\.com$/.test(u.hostname) && u.searchParams.get('jk')===s.key.slice(7)
      if(s.key.startsWith('djc-')) return u.hostname==='www.dentistjobconnect.com' && u.pathname.startsWith('/job/'+s.key.slice(4)+'/')
    } catch { return false }
    return false
  })
}
export function relatedNote(p:LiveOffice,a:Ad) {
  return p.profile?.notes?.filter(n=>sameAd(n,a)).sort((a,b)=>b.date.localeCompare(a.date))[0]
}
type Conflict=NonNullable<Ad['conflicts']>[number]
export function reconcile(l:Listing,p:LiveOffice):Listing {
  const a=l.ad
  const note=relatedNote(p,a)
  const conflicts=new Set<Conflict>(a.conflicts)
  // Withhold conflicting legacy summaries. A subsequent primary v2 check
  // can supersede an older dated summary. Sloop pay stays suppressed.
  if(sloop(p) && a.compensation) conflicts.add('pay')
  if(note && (!a.sources.some(s=>s.current && s.reliability==='primary') || !a.lastVerified || note.date>=a.lastVerified)) {
    const text=note.text
    const posted=/\bposted (\d{4}-\d{2}-\d{2})\b/i.exec(text)?.[1]
    if(posted && a.posted && a.posted!==posted) conflicts.add('posted')
    if(a.compensation && /\bno (?:salary (?:figure|amount)|numeric pay|pay rate|compensation figure)\b/i.test(text)) conflicts.add('pay')
    if(a.schedule!=='unspecified' && /\bno (?:compensation figure or )?schedule (?:appears|specified|given|provided)\b/i.test(text)) conflicts.add('schedule')
  }
  if(!conflicts.size) return l
  const ad={...a,conflicts:[...conflicts]}
  if(conflicts.has('posted')) ad.posted=null
  if(conflicts.has('pay')) delete ad.compensation
  if(conflicts.has('schedule')) {
    ad.schedule='unspecified'
    delete ad.hoursPerWeek
    delete ad.saturdaysPerMonth
    delete ad.days
    delete ad.shift
  }
  return {...l,ad}
}

// The immutable journal preserves each original observation. The public view
// also withholds disputed comparison values from prior event rows.
export function safeEvent(event:Activity,ad:Ad):Activity {
  if(!ad.conflicts?.length) return event
  const hidden=new Set<string>()
  if(ad.conflicts.includes('posted')) hidden.add(terms.posted)
  if(ad.conflicts.includes('pay')) for(const k of ['advertised','guarantee','duration','variable','lab','bonus','ce','benefits'] as const) hidden.add(terms[k])
  if(ad.conflicts.includes('schedule')) for(const k of ['schedule','days','shift','hours','saturdays'] as const) hidden.add(terms[k])
  const changes=event.changes.filter(d=>!hidden.has(d.field))
  return {...event,changes,improved:event.improved && changes.length===event.changes.length}
}

// A narrow set of positive statements in an exact-source directory review
// can supplement legacy flags. Keep that evidence labeled and separately dated.
export function support(ad:Ad,office:LiveOffice) {
  const note=relatedNote(office,ad)
  const text=note?.text || ''
  const credible=!!note && !/\b(?:no|without|lacks|unclear|unknown|not)\b[^.]{0,40}\bmentor/i.test(text)
  const mentoring=credible && !ad.clinical?.mentorship && !ad.conflicts?.some(k=>['mentorship','clinical'].includes(k)) &&
    /\boffers mentoring\b|\band mentoring\.|\bMentoring, potential buy-in\b|\bmentorship available\b/i.test(text)
  const growth=!ad.ownership && !ad.conflicts?.includes('ownership') && /\b(?:possible|potential) (?:buy-in|partnership)\b/i.test(text)
  const volume=!ad.conflicts?.includes('clinical') && /\b(?:over |reports )?\d+\+? new[- ]patient(?:s| opportunities) per month\b/i.test(text)
  const guarantee=!ad.compensation?.guarantee && !ad.conflicts?.includes('pay') && /\bdaily guarantee amount unspecified\b/i.test(text)
  return {note,mentoring,growth,volume,guarantee}
}
export type Support=ReturnType<typeof support>
