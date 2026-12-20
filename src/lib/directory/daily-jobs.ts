import type {LiveOffice} from './live-directory'

export type DailyAd = {
  office: string
  binding: string
  source: string
  posted: string | null
  change: 'posted' | 'found' | 'changed' | 'refreshed' | 'reopened' | 'unchanged' | 'unknown'
  schedule: 'full' | 'part' | 'either' | 'contract' | 'unspecified'
  timing: 'class2027' | 'discussion' | 'unspecified'
  newGrads: boolean
  advertised: [number,number,'day'|'year'] | null
}
export type DailyFeed = {version:1; checkedAt:string; jobs:DailyAd[]}

// No URLs or free-form source text are accepted from the feed. For public
// boards with query-based links, show the public reference instead of a session URL.
const fixed = new Map<string,[string,string?]>([
  ['first-dental',['Practice careers','https://www.firstdentalchicago.com/about/careers/']],
  ['bloomingdale',['Practice ad','https://dentistinbloomingdaleil.com/careers/associate-dentist']],
  ['cds-flex',['Chicago Dental Society','https://www.cds.org/career/associate-dentist/']],
  ['cds-sloop',['Chicago Dental Society','https://www.cds.org/career/associate-dentist-opportunity-south-loop/']],
  ['cds-smile-science',['Chicago Dental Society','https://www.cds.org/career/become-a-part-of-something-special/']],
  ['djc-11266',['Dentist Job Connect 11266','https://www.dentistjobconnect.com/job/11266/associate-dentist-river-forest-il-chicago-path-to-ownership-buy-in-mentorship-digital-workflow-supportive-private-practice/']],
  ['paycor-flossmoor',['Paycor · Flossmoor']],
  ['aspen-R2026-014872',['Aspen R2026-014872','https://aspendental.wd1.myworkdayjobs.com/en-US/careers_aspen_dental/job/Chicago-Illinois/XMLNAME---Associate-Dentist_R2026-014872']],
])
export function adSource(key:string): [string,string?] | undefined {
  if (fixed.has(key)) return fixed.get(key)
  if (/^adp-\d{6,9}$/.test(key)) return ['ADP '+key.slice(4)]
  if (/^indeed-[a-f0-9]{16}$/.test(key)) return ['Indeed · '+key.slice(7)]
  if (/^hireology-\d{6,9}$/.test(key)) return ['Hireology '+key.slice(10)]
  if (/^aspen-R20\d\d-\d{6}$/.test(key)) return ['Aspen '+key.slice(6)]
  if (/^djc-\d{4,7}$/.test(key)) return ['Dentist Job Connect '+key.slice(4)]
}
// Keep the v1 validator and its machine-readable schema in lockstep.
export const sourceKeys = [...fixed.keys()]
// Matches decisions.IDENTIFIER. The directory join is mandatory for all IDs.
export const officeIdPattern = /^[a-zA-Z0-9-]{3,100}$/
const exact = (v:unknown, fields:string) => !!v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===fields.split(' ').length && fields.split(' ').every(k=>Object.hasOwn(v,k))
function validDate(s:string) {
  return /^20\d\d-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s
}
function validPay(a:DailyAd['advertised']) {
  if (a===null) return true
  if (!Array.isArray(a) || a.length!==3) return false
  const [lo,hi,unit]=a
  return Number.isInteger(lo) && Number.isInteger(hi) && lo<=hi &&
    ((unit==='year' && lo>=30000 && hi<=1000000) || (unit==='day' && lo>=100 && hi<=5000))
}

export function parseFeed(input:unknown, now=Date.now()):DailyFeed {
  const v=input as DailyFeed
  if (!exact(v,'checkedAt jobs version') || v.version!==1 || typeof v.checkedAt!=='string' ||
    !/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:Z|[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)$/.test(v.checkedAt) ||
    !validDate(v.checkedAt.slice(0,10)) || !Number.isFinite(Date.parse(v.checkedAt)) ||
    Date.parse(v.checkedAt)>now+300000 || !Array.isArray(v.jobs) || !v.jobs.length ||
    v.jobs.length>1000) throw Error('Invalid job check')
  const seen=new Set<string>()
  for (const a of v.jobs) {
    if (!exact(a,'advertised binding change newGrads office posted schedule source timing') ||
        typeof a.office!=='string' || !officeIdPattern.test(a.office) ||
        typeof a.binding!=='string' || !/^[a-f0-9]{64}$/.test(a.binding) ||
        typeof a.source!=='string' || !adSource(a.source) || seen.has(a.source) ||
        typeof a.newGrads!=='boolean' || !validPay(a.advertised) ||
        !['class2027','discussion','unspecified'].includes(a.timing) ||
        !['full','part','either','contract','unspecified'].includes(a.schedule) ||
        !['posted','found','changed','refreshed','reopened','unchanged','unknown'].includes(a.change) ||
        (a.change==='posted' && !a.posted) ||
        (a.posted!==null && (typeof a.posted!=='string' || !validDate(a.posted) ||
        a.posted>v.checkedAt.slice(0,10)))) throw Error('Invalid job record')
    seen.add(a.source)
  }
  return v
}

export type OfficeKey=Pick<LiveOffice,'practice_name'|'address'|'city'|'state'|'zip'|'phone'|'website'>
export function directOffice(p:LiveOffice) {
  return !p.archive && p.proof?.grade==='direct' && !p.profile?.notes?.some(n=>n.kind==='contact') &&
    (!p.web_check || ['open_verified','open_corrected'].includes(p.web_check.effect)) &&
    !!p.practice_name && !!p.address && !!p.city && !!p.zip && !!p.state
}
export async function officeBinding(p:OfficeKey) {
  const fields=[p.practice_name,p.address,p.city,p.state,p.zip,p.phone,p.website]
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(fields)))
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
}

export async function linkAds(feed:DailyFeed,offices:LiveOffice[]) {
  const byId=new Map<string,LiveOffice|null>()
  for(const p of offices) {
    const k=p.location_id
    if(k) byId.set(k,byId.has(k)?null:p)
  }
  const results=await Promise.all(feed.jobs.map(async ad=>{
    const office=byId.get(ad.office)
    if (!office || !directOffice(office) ||
        await officeBinding(office)!==ad.binding) return null
    return {ad:ad.source==='cds-sloop' || /\bsloop dental\b/i.test(office.practice_name || '') ?
      {...ad,advertised:null} : ad,office}
  }))
  return results.filter(r=>r!==null)
}
