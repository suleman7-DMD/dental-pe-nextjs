import type {Ad, Difference, Kind} from './public'
import type {Status} from './contract'

export const schedules={full:'Full-time',part:'Part-time',either:'Full or part-time',contract:'Contract',unspecified:''}
export const titles={dentist:'Dentist',general_dentist:'General dentist',associate:'Associate dentist',lead:'Lead dentist',director:'Clinical director',partner:'Partner',locum:'Locum dentist',pediatric:'Pediatric dentist',specialist:'Specialist'}
export const statuses:Record<Status,string>={
  ad_visible:'Ad seen',confirmed_open:'Employer confirmed open',confirmed_closed:'Employer confirmed closed',
  inaccessible:'Source unavailable',expired:'Ad expired',missing:'Absent from check',
}
export const activities:Record<Kind,string>={
  ...statuses,baseline:'First check here',posted:'New posting',found:'Newly found',reposted:'Ad reposted',refreshed:'Ad refreshed',
  reopened:'Employer confirmed reopening',restored:'Ad visible again',updated:'Terms changed',reported:'Update reported',
}
export const terms={
  posted:'Posted',lastListed:'Listing date',title:'Role',employerGroup:'Group',requisition:'Requisition',schedule:'Schedule',employment:'Employment',days:'Days',shift:'Shift',
  hours:'Hours per week',saturdays:'Saturdays per month',advertised:'Advertised pay',guarantee:'Guarantee or draw',duration:'Duration',
  variable:'Variable pay',lab:'Lab fees',bonus:'Signing bonus',ce:'Continuing education',benefits:'Benefits',ownership:'Ownership path',
  timing:'Class of 2027',graduates:'New graduates',future:'Discuss future start',experience:'Experience',residency:'Residency',
  mentorship:'Mentorship',otherDentists:'Other dentists',patients:'Patient volume',newPatients:'New patients per month',assistants:'Assistants',
  hygiene:'Hygiene support',procedures:'Procedures',equipment:'Equipment',mix:'Payer mix',conflicts:'Conflicting sources',status:'Verification',
} as const
export type Field=keyof typeof terms
export type Facts=Partial<Record<Field,string>>
const fmt=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2})
export const money=(n:number)=>fmt.format(n)
const labels:Record<string,string>={ce:'CE',pto:'PTO',cbct:'CBCT',cad_cam:'CAD/CAM',digital_xray:'Digital X-ray','3d_printing':'3D printing',on_site:'On-site mentor',paid_associate_to_owner:'Paid associate-to-owner track',nonrecoverable:'Nonrecoverable guarantee',draw_unspecified:'Draw, recovery terms unknown',production_unspecified:'Production, basis unknown',path_mentioned:'Path mentioned',newGrads:'New graduates',dental_dreams:'Dental Dreams',other_verified_group:'Verified group',pds_health:'PDS Health',selfPay:'Self-pay',ppo:'PPO',not_required:'Not required'}
export const readable=(s:string)=>labels[s] || s[0].toUpperCase()+s.slice(1).replaceAll('_',' ')
export function advertised(a:NonNullable<NonNullable<Ad['compensation']>['advertised']>) {
  return money(a.min)+(a.min!==a.max?'–'+money(a.max):'')+'/'+a.unit
}
export const duration=(v:number,unit:string)=>v+' '+(v===1?unit.replace(/s$/,''):unit)
function range(v:{min:number;max:number}) {return v.min===v.max?String(v.min):v.min+'–'+v.max}
const list=(arr:string[])=>arr.map(readable).sort().join(', ')
export function facts(a:Ad):Facts {
  const pay=a.compensation, g=pay?.guarantee, c=a.clinical
  const out:Facts={title:titles[a.title],status:statuses[a.status]}
  if(a.employerGroup) out.employerGroup=readable(a.employerGroup)
  if(a.requisition) out.requisition=a.requisition
  if(a.posted) out.posted=a.posted
  if(a.lastListed) out.lastListed=a.lastListed
  if(schedules[a.schedule]) out.schedule=schedules[a.schedule]
  if(a.employment) out.employment=readable(a.employment)
  if(a.days) out.days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].filter(d=>(a.days as string[]).includes(d)).join(', ')
  if(a.shift) out.shift=a.shift.from+'–'+a.shift.to
  if(a.hoursPerWeek!=null) out.hours=String(a.hoursPerWeek)
  if(a.saturdaysPerMonth!=null) out.saturdays=String(a.saturdaysPerMonth)
  if(pay?.advertised) out.advertised=advertised(pay.advertised)
  if(g) out.guarantee=readable(g.kind)+' · '+money(g.amount)+'/'+g.unit
  if(g?.duration) out.duration=duration(g.duration.value,g.duration.unit)
  if(pay?.variable) out.variable=pay.variable.map(p=>p.percent+'% '+readable(p.basis).toLowerCase()).sort().join(', ')
  if(pay?.labFees || pay?.labFeePercent!=null) out.lab=[pay.labFees && readable(pay.labFees),pay.labFeePercent!=null?pay.labFeePercent+'%':''].filter(Boolean).join(' · ')
  if(pay?.signingBonus!=null) out.bonus=money(pay.signingBonus)
  if(pay?.ceAllowance!=null) out.ce=money(pay.ceAllowance)
  if(pay?.benefits) out.benefits=list(pay.benefits)
  if(a.ownership) out.ownership=readable(a.ownership)
  if(a.timing!=='unspecified') out.timing=a.timing==='class2027'?'Explicitly recruited':'Discussion invited'
  if(a.newGrads) out.graduates=a.newGrads==='yes'?'Welcome':'Not accepted'
  if(a.futureStart) out.future=readable(a.futureStart)
  if(a.experienceMonths!=null) out.experience=a.experienceMonths===0?'None required':duration(a.experienceMonths,'months')
  if(a.residency) out.residency=readable(a.residency)
  if(c?.mentorship) out.mentorship=readable(c.mentorship)
  if(c?.otherDentists) out.otherDentists=readable(c.otherDentists)
  if(c?.patients) out.patients=range(c.patients)+'/'+c.patients.period
  if(c?.newPatientsPerMonth) out.newPatients=range(c.newPatientsPerMonth)
  if(c?.assistants) out.assistants=readable(c.assistants)
  if(c?.hygiene) out.hygiene=readable(c.hygiene)
  if(c?.procedures) out.procedures=list(c.procedures)
  if(c?.technology) out.equipment=list(c.technology)
  if(c?.mix) out.mix=Object.entries(c.mix).filter(([k])=>k!=='basis').map(([k,n])=>readable(k)+' '+n+'%').sort().join(', ')+' of '+c.mix.basis
  if(a.conflicts) out.conflicts=list(a.conflicts)
  return out
}
export function differences(before:Facts,after:Facts):Difference[] {
  return (Object.keys(terms) as Field[]).filter(k=>before[k]!==after[k])
    .map(k=>({field:terms[k],before:before[k]??null,after:after[k]??null}))
}
export const mentor=(a:Ad)=>!!a.clinical?.mentorship && a.clinical.mentorship!=='none'
export function isGuarantee(g:NonNullable<Ad['compensation']>['guarantee']) {
  return !!g && g.amount>0 && (g.kind==='guarantee'||g.kind==='nonrecoverable')
}
// A positive signal describes the specific change. It never implies a better offer overall.
export function positiveChange(previous:Ad,current:Ad) {
  const p=previous.compensation,n=current.compensation
  const g=p?.guarantee,h=n?.guarantee,x=p?.advertised,y=n?.advertised
  return !!((g && h && isGuarantee(g) && g.kind===h.kind && g.unit===h.unit && h.amount>g.amount) ||
    (x && y && x.unit===y.unit && y.min>x.min && y.max>=x.max) ||
    (previous.newGrads!=='yes' && current.newGrads==='yes') ||
    (previous.timing!=='class2027' && current.timing==='class2027') ||
    (!mentor(previous) && mentor(current)))
}
