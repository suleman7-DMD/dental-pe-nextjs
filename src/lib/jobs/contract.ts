import {z} from 'zod'
import {officeIdPattern, parseFeed, sourceKeys, type DailyFeed} from '../directory/daily-jobs'

export const day = z.iso.date().regex(/^20\d\d-/)
export const instant = z.iso.datetime({offset:true,precision:0}).regex(/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:Z|[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)$/)
const count = z.int().min(0).max(100000)
const percent = z.number().min(0).max(100)
const dollars = z.number().min(0).max(2_000_000)
const office = z.string().regex(officeIdPattern).describe('Exact location_id from the expanded public directory. Resolve name, full address including suite, city, state, ZIP, website and coordinates from this row. Do not copy any contact fields.')
const binding = z.string().regex(/^[a-f0-9]{64}$/).describe('SHA-256 hex of compact UTF-8 JSON [practice_name,address,city,state,zip,phone,website] in this order. Preserve nulls and exact spelling.')
const source = z.union([z.enum(sourceKeys),z.string().regex(/^(?:adp-\d{6,9}|indeed-[0-9a-f]{16}|hireology-\d{6,9}|aspen-R20\d\d-\d{6}|djc-\d{4,7})$/)])
const schedules = z.enum(['full','part','either','contract','unspecified'])
const timing = z.enum(['class2027','discussion','unspecified'])
const change = z.enum(['posted','found','changed','refreshed','reopened','unchanged','unknown'])
const oldRow = z.strictObject({
  office,binding,source,posted:day.nullable(),schedule:schedules,timing,newGrads:z.boolean(),change,
  advertised:z.union([
    z.tuple([z.int().min(100).max(5000),z.int().min(100).max(5000),z.literal('day')]),
    z.tuple([z.int().min(30000).max(1000000),z.int().min(30000).max(1000000),z.literal('year')]),
  ]).nullable(),
})
export const v1Schema=z.strictObject({version:z.literal(1),checkedAt:instant,jobs:z.array(oldRow).min(1).max(1000)})

export const runKey = z.string().regex(/^(?:legacy|run)-20[0-9]{6}T[0-9]{6}Z(?:-[0-9]{1,5})?$/)
const scannerKey = z.string().regex(/^run-20[0-9]{6}T[0-9]{6}Z(?:-[0-9]{1,5})?$/)
const jobKey = z.string().regex(/^job-[a-f0-9]{24}$/).describe('Opaque stable public ID for one office and requisition. Never encode private tracker IDs.')
export const units = ['hour','day','week','month','year'] as const
const hours = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const yesNo = z.enum(['yes','no'])
const range = z.strictObject({min:count,max:count,period:z.enum(['shift','day','week','month'])})
const fee = z.strictObject({percent,basis:z.enum(['gross_production','adjusted_production','net_production','production_unspecified','collections','net_collections'])})
const pay = z.strictObject({
  advertised:z.strictObject({min:dollars,max:dollars,unit:z.enum(units)}).optional(),
  guarantee:z.strictObject({
    amount:dollars, unit:z.enum(units), kind:z.enum(['guarantee','nonrecoverable','recoverable_draw','draw_unspecified']),
    duration:z.strictObject({value:z.int().positive().max(1000),unit:z.enum(['days','shifts','weeks','months','years'])}).optional(),
  }).optional(),
  variable:z.array(fee).min(1).max(6).optional(),
  labFees:z.enum(['deducted','shared','covered']).optional(),labFeePercent:percent.optional(),
  signingBonus:dollars.optional(),ceAllowance:dollars.optional(),
  benefits:z.array(z.enum(['health','vision','dental','life','disability','malpractice','retirement','pto','ce','relocation','licensure','visa','tuition'])).min(1).max(12).optional(),
})
const clinical = z.strictObject({
  mentorship:z.enum(['offered','on_site','structured','none']).optional(),
  otherDentists:z.enum(['present','overlap','absent']).optional(),
  patients:range.optional(),newPatientsPerMonth:z.strictObject({min:count,max:count}).optional(),
  assistants:z.enum(['dedicated','shared','available','none']).optional(), hygiene:z.enum(['dedicated','shared','available','none']).optional(),
  procedures:z.array(z.enum(['general','restorative','endo','surgery','implants','aligners','pediatric','cosmetic','perio','prosthetics','sedation'])).min(1).max(10).optional(),
  technology:z.array(z.enum(['digital_xray','scanner','cbct','cad_cam','microscope','laser','3d_printing','digital_records'])).min(1).max(8).optional(),
  // Only a directly quantified employer statement about this location.
  mix:z.strictObject({basis:z.enum(['visits','patients','collections']),ppo:percent.optional(),medicaid:percent.optional(),selfPay:percent.optional(),other:percent.optional()}).optional(),
})
export const states=['ad_visible','confirmed_open','inaccessible','expired','missing','confirmed_closed'] as const
export const evidenceKey=z.union([source,z.string().regex(/^(?:office-careers|office-site|office-notice|employer-job|society-ad|board-ad)-[a-f0-9]{16}$/)])
// No user-supplied URL, prose, campaign narrative, contact field or attachments.
// URLs are constructed from approved board keys or looked up in the bound office.
const reference=z.strictObject({
  key:evidenceKey, type:z.enum(['employer_ad','employer_notice','society','board','agency']),
  checked:day, reliability:z.enum(['primary','corroborated','secondary']),
  current:z.boolean(), officeLink:z.enum(['website','careers','work']).optional(),
})
export const conflictKeys=['pay','schedule','graduates','mentorship','ownership','experience','clinical','posted'] as const
export const publicJob=z.strictObject({
  id:jobKey,office,binding,identity:z.literal('verified_single_office'),
  employerGroup:z.enum(['aspen','dental_dreams','heartland','dentologie','american_dental','dental_associates','pds_health','family_dental','other_verified_group']).optional(),
  requisition:z.string().regex(/^(?:[A-Z]{0,5}[0-9]{4,9}|[A-Z]{0,4}\d{4}-\d{3,8}|[A-Z]{1,5}-\d{3,9})$/).optional(),
  title:z.enum(['dentist','general_dentist','associate','lead','director','partner','locum','pediatric','specialist']),
  schedule:schedules,employment:z.enum(['employee','contractor','temporary','permanent']).optional(),
  days:z.array(z.enum(['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])).min(1).max(7).optional(),
  shift:z.strictObject({from:hours,to:hours}).optional(),hoursPerWeek:z.number().min(1).max(100).optional(),
  saturdaysPerMonth:z.int().min(0).max(5).optional(),
  posted:day.nullable().describe('Original posting date only. Null if the board may be showing a refresh.'),
  lastListed:day.optional().describe('Latest date on the listing, including a documented repost. Does not overwrite the original posting date.'),
  firstSeen:day,lastVerified:day.nullable(),lastChanged:day.nullable(),
  status:z.enum(states),change:z.enum([...change.options,'reposted']),
  timing,newGrads:yesNo.optional(),futureStart:yesNo.optional(),
  experienceMonths:z.int().min(0).max(600).optional(),residency:z.enum(['required','preferred','not_required']).optional(),
  ownership:z.enum(['partnership','buy_in','equity','paid_associate_to_owner','path_mentioned','none']).optional(),
  compensation:pay.optional(),clinical:clinical.optional(),
  sources:z.array(reference).min(1).max(8),conflicts:z.array(z.enum(conflictKeys)).min(1).max(8).optional(),
})
export const v2Schema=z.strictObject({
  version:z.literal(2),run:z.strictObject({
    id:scannerKey,revision:z.int().positive().max(2_000_000_000),previous:runKey.nullable(),previousComparable:runKey.nullable(),
    researchAt:instant,publishedAt:instant,mode:z.enum(['snapshot','delta']),completeness:z.enum(['complete','partial','failed']),
  }),
  jobs:z.array(publicJob).max(2500),
})
export type Job=z.infer<typeof publicJob>
export type Source=Job['sources'][number]
export type Status=Job['status']
export type V2=z.infer<typeof v2Schema>
export type Packet=DailyFeed|V2
export type Run=V2['run']

export const faults=['schema','malformed','duplicate','source','identity','conflict','future','order','gap','failed','partial','unsafe','rollback','storage','upstream','directory','replaced_history','no_feed','catching_up','oversize'] as const
export type Fault=typeof faults[number]
export class Reject extends Error {
  constructor(public code:Fault){super(code)}
}
export function demand(condition:unknown,code:Fault='schema'):asserts condition {
  if (!condition) throw new Reject(code)
}
export const faultCode=(e:unknown,fallback:Fault='schema'):Fault=>e instanceof Reject?e.code:fallback
function unique(rows:unknown[]) {demand(new Set(rows).size===rows.length,'duplicate')}
export const active=(status:Status)=>status==='confirmed_open'||status==='ad_visible'
export const primary=(s:Source)=>s.current && s.reliability==='primary' && (s.type==='employer_ad'||s.type==='employer_notice') &&
  (s.key.startsWith('office-') || s.key.startsWith('employer-job-') || /^(?:adp-|aspen-|hireology-|paycor-|first-dental$|bloomingdale$)/.test(s.key))
function verify(v:V2,now:number) {
  const {run,jobs}=v
  const research=Date.parse(run.researchAt), publish=Date.parse(run.publishedAt)
  demand(research<=publish && publish<=now+300000,'future')
  demand(run.id.replace(/-\d+$/,'')==='run-'+timestamp(research),'order')
  const date=run.researchAt.slice(0,10)
  if (run.completeness==='failed') demand(!jobs.length)
  if (run.mode==='snapshot' && run.completeness==='complete') demand(jobs.length>0)
  unique(jobs.map(j=>j.id))
  unique(jobs.flatMap(j=>j.sources.map(s=>s.key)))
  unique(jobs.filter(j=>j.requisition).map(j=>[j.employerGroup && j.employerGroup!=='other_verified_group'?j.employerGroup:j.office,j.requisition].join('|')))
  for (const job of jobs) {
    demand([job.posted,job.lastListed,job.firstSeen,job.lastVerified,job.lastChanged,...job.sources.map(s=>s.checked)].every(v=>!v||v<=date),'future')
    demand(!job.lastListed || !job.posted || job.posted<=job.lastListed,'order')
    const refs=job.sources.filter(s=>s.current)
    demand(refs.length && refs.every(s=>s.checked===date),'source')
    for (const r of job.sources) {
      if (/^(?:office-|employer-job-)/.test(r.key)) demand(r.officeLink && /^employer_/.test(r.type),'source')
      if (/^indeed-|^board-ad-|^djc-/.test(r.key)) demand(r.type==='board'||r.type==='agency','source')
      if (/^(?:cds-|society-ad-)/.test(r.key)) demand(r.type==='society','source')
      if (/^(?:board-ad-|society-ad-)/.test(r.key)) demand(r.officeLink,'source')
    }
    if (active(job.status)) demand(job.lastVerified===date && refs.some(s=>s.checked===date && s.reliability!=='secondary'),'source')
    if (job.status==='confirmed_closed' || job.status==='confirmed_open') {
      demand(job.lastVerified===date && refs.some(s=>s.type==='employer_notice' && s.checked===date && primary(s)),'source')
    }
    demand(job.firstSeen<=date && (!job.lastVerified || job.lastVerified>=job.firstSeen))
    if(job.change==='posted') demand(job.posted && active(job.status))
    if(job.change==='reopened') demand(job.status==='confirmed_open','source')
    if(job.change==='reposted') demand(active(job.status) && job.lastListed,'source')
    if(job.change==='refreshed') demand(active(job.status),'source')
    const pay=job.compensation, c=job.clinical
    for(const r of [pay?.advertised,c?.patients,c?.newPatientsPerMonth]) if(r) demand(r.min<=r.max)
    for(const arr of [job.days,pay?.benefits,c?.procedures,c?.technology,job.conflicts,pay?.variable?.map(s=>s.basis)]) if(arr) unique(arr)
    if(c?.mix) {
      const parts=[c.mix.ppo,c.mix.medicaid,c.mix.selfPay,c.mix.other].filter((v):v is number=>v!==undefined)
      demand(parts.length && parts.reduce((s,n)=>s+n,0)<=100 && refs.some(primary),'source')
    }
    if(job.employerGroup || (job.ownership && job.ownership!=='none') || pay?.guarantee) demand(refs.some(primary),'source')
    if(job.sources.some(s=>s.key==='cds-sloop')) {
      demand(!pay,'conflict')
      if(!refs.some(primary)) demand(job.schedule==='unspecified' && !job.days && !job.shift && !job.hoursPerWeek && job.saturdaysPerMonth==null,'conflict')
    }
    if(job.sources.some(s=>s.key==='cds-flex') && !refs.some(primary)) demand(!pay,'conflict')
    const conflict=job.conflicts||[]
    if(conflict.includes('pay')) demand(!pay,'conflict')
    if(conflict.includes('schedule')) demand(job.schedule==='unspecified' && !job.days && !job.shift && !job.hoursPerWeek && job.saturdaysPerMonth==null,'conflict')
    if(conflict.includes('graduates')) demand(job.timing==='unspecified' && !job.newGrads && !job.futureStart,'conflict')
    if(conflict.includes('mentorship')) demand(!c?.mentorship,'conflict')
    if(conflict.includes('clinical')) demand(!c,'conflict')
    if(conflict.includes('ownership')) demand(!job.ownership,'conflict')
    if(conflict.includes('experience')) demand(job.experienceMonths==null && !job.residency,'conflict')
    if(conflict.includes('posted')) demand(!job.posted,'conflict')
  }
}
export const timestamp=(value:number)=>new Date(value).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z'

// JSON.parse alone silently keeps the last value for a duplicate key. Check the
// tokens as well, including escaped keys. No input is included in error output.
export function decode(text:string):unknown {
  demand(text.length<=4_000_000,'oversize')
  let data
  try { data=JSON.parse(text) } catch { throw new Reject('malformed') }
  const stack:Set<string>[]=[]
  for(const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}[\]]/g)) {
    if(token==='{'||token==='[') {
      demand(stack.length<24,'unsafe')
      stack.push(new Set())
    } else if(token==='}'||token===']') stack.pop()
    else if(token.endsWith(':')) {
      const key=JSON.parse(token.slice(0,-1))
      const fields=stack.at(-1)!
      demand(!fields.has(key),'duplicate')
      demand(!['__proto__','constructor','prototype'].includes(key),'unsafe')
      fields.add(key)
    }
  }
  return data
}
export function packet(value:unknown,now=Date.now()):Packet {
  if ((value as DailyFeed|null)?.version===1) {
    try {return parseFeed(value,now)} catch {throw new Reject('schema')}
  }
  const result=v2Schema.safeParse(value)
  demand(result.success)
  verify(result.data,now)
  return result.data
}
