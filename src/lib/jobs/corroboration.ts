import type {LiveOffice} from '../directory/live-directory'
import type {ProfileNote} from '../directory/profiles'
import {sloop,sourceNote,type Ad,type Activity,type Listing} from './public'
import {terms} from './facts'

export function sameAd(n:ProfileNote,a:Ad) {
  return a.sources.some(s=>s.current && sourceNote(n,s))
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
  const employer=a.sources.some(s=>s.current && s.reliability==='primary' && s.type.startsWith('employer_'))
  if(a.compensation && (sloop(p) || (!employer && a.sources.some(s=>s.key==='cds-flex')))) conflicts.add('pay')
  if(a.schedule!=='unspecified' && !employer && a.sources.some(s=>s.key==='cds-sloop')) conflicts.add('schedule')
  if(note && (!a.sources.some(s=>s.current && s.reliability==='primary') || !a.lastVerified || note.date>=a.lastVerified)) {
    const text=note.text
    const posted=/\bposted (\d{4}-\d{2}-\d{2})\b/i.exec(text)?.[1]
    if(posted && a.posted && a.posted!==posted && a.lastListed!==posted) conflicts.add('posted')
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
  const recent=note && ad.lastVerified && Math.abs(Date.parse(ad.lastVerified)-Date.parse(note.date))<=90*86_400_000
  // Leave a dated review readable, but do not turn negative or stale
  // statements into search flags. Look at a clause at a time.
  const text=recent?note.text.split(/(?<=[.!?])\s+|,\s+(?:but|and)\s+(?=no\b)/i)
    .map(s=>s.replace(/\s+and (?:gives|offers|provides|states) no\b.*/i,''))
    .filter(s=>!/\b(?:no|without|lacks?|unclear|unknown|not|never|unverified|unconfirmed|unavailable|denies|doesn’t|doesn't)\b/i.test(s)).join(' '):''
  const mentoring=!ad.clinical?.mentorship && !ad.conflicts?.some(k=>['mentorship','clinical'].includes(k)) &&
    /\boffers mentoring\b|\band mentoring\.|\bMentoring, potential buy-in\b|\bmentorship available\b/i.test(text)
  const growth=!ad.ownership && !ad.conflicts?.includes('ownership') && /\b(?:possible|potential) (?:buy-in|partnership)\b/i.test(text)
  const volume=!ad.conflicts?.includes('clinical') && /\b(?:over |reports )?\d+\+? new[- ]patient(?:s| opportunities) per month\b/i.test(text)
  const guarantee=!ad.compensation?.guarantee && !ad.conflicts?.includes('pay') && /\bdaily guarantee amount unspecified\b/i.test(text)
  return {note,mentoring,growth,volume,guarantee}
}
export type Support=ReturnType<typeof support>
