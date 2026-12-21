import type {ProfileNote} from '../directory/profiles'
import type {Index} from '../opportunities/recommend'
import type {Dot} from './model'

export const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const names='(?:'+days.join('|')+')'
const list=names+'(?:(?:, |, and | and | through | to )'+names+')*'
const time='(1[0-2]|[1-9])(?::([0-5][0-9]))? (am|pm)'
const windowPattern=new RegExp('\\b('+list+') (?:from )?'+time+' (?:to|until) '+time+'\\b','gi')
const qualified=/\b(?:alternat\w*|rotat\w*|appointment\w*|occasional\w*|some|two per|twice|once|every|except\w*|may|select\w*|availab\w*|when|usually|limited|specific|only|call|var\w+|other|flexible|seasonal|monthly|first|second|third|fourth|as needed|by request|summer|winter|sometimes|closed for|lunch|break|temporar\w*|rolling|week|holiday\w*|conflict\w*|differ\w*|separate|disagree\w*|instead|elsewhere|contradict\w*|emergency|split)\b/i
const minute=(h:string,m:string|undefined,half:string)=>(Number(h)%12+(half.toLowerCase()==='pm'?12:0))*60+Number(m||0)
export type Window={day:number;from:number;to:number}

/** Conservative transcription of an explicit day list followed by both
 * clock endpoints. Reject qualified, duplicate and ambiguous statements.
 * Unmentioned days, partial hours and office closures never imply coverage. */
export function postedWindows(note:ProfileNote):Window[] {
  if(note.kind!=='hours'||note.scope!=='office'||note.method||qualified.test(note.text))return []
  const slots:Window[]=[]
  for(const m of note.text.matchAll(windowPattern)) {
    const indices=[...m[1].matchAll(new RegExp(names,'gi'))].map(d=>days.indexOf(d[0][0].toUpperCase()+d[0].slice(1).toLowerCase()))
    const span=/ through | to /i.test(m[1])
    if(span) {
      if(indices.length!==2||indices[1]<=indices[0])return []
      for(let i=indices[0]+1;i<indices[1];i++)indices.push(i)
    }
    const from=minute(m[2],m[3],m[4]),to=minute(m[5],m[6],m[7])
    if(from<5*60||to>23*60||to<=from||to-from>14*60)return []
    for(const day of indices) {
      if(day<0||slots.some(s=>s.day===day))return []
      slots.push({day,from,to})
    }
  }
  const rest=note.text.replace(windowPattern,'')
  if(slots.some(s=>new RegExp('\\b'+days[s.day]+'s?\\b','i').test(rest)))return []
  return slots
}
export function scheduleFor(dot:Dot) {
  const notes=dot.row.office.profile?.notes?.filter(n=>n.scope==='office'&&n.kind==='hours'&&!n.method)
  if(notes?.length!==1)return
  const windows=postedWindows(notes[0])
  if(windows.length)return {note:notes[0],windows}
}
const specialties=[
  ['Periodontics',/\bperiodont(?:ist|ists|ics)\b/i],
  ['Endodontics',/\bendodont(?:ist|ists|ics)\b/i],
  ['Oral surgery',/\boral (?:and maxillofacial )?surge(?:ry|on|ons)\b/i],
  ['Orthodontics',/\borthodont(?:ist|ists|ics)\b/i],
  ['Pediatric dentistry',/\bpediatric dent(?:ists?|istry)\b/i],
  ['Prosthodontics',/\bprosthodont(?:ist|ists|ics)\b/i],
] as const
export function mentions(dots:Dot[]) {
  return specialties.flatMap(([label,terms])=>{
    const found=dots.filter(d=>d.row.office.profile?.notes?.some(n=>n.scope==='office'&&n.tags.includes('multispecialty')&&
      !/\b(no|not|refer\w*|without|unknown|off-site)\b/i.test(n.text)&&terms.test(n.text)))
    return found.length?[{label,found}]:[]
  })
}

export function access(dots:Dot[],index:Index) {
  const hours=dots.flatMap(dot=>{
    const table=scheduleFor(dot)
    return table?[{dot,...table}]:[]
  })
  const byHour=days.map((_,day)=>Array.from({length:13},(_,k)=>{
    const h=k+7
    return hours.filter(r=>r.windows.some(w=>w.day===day&&w.from<=h*60&&w.to>=(h+1)*60)).map(r=>r.dot)
  }))
  const products=index.options.filter(o=>o.group==='plan').flatMap(({id,label})=>{
    const direct:Dot[]=[],directory:Dot[]=[],excluded:Dot[]=[]
    for(const d of dots) {
      const opt=d.row.facts.get(id),out=d.row.facts.get('excluded_'+id)
      if(out?.scope==='office'&&out.kind==='documented')excluded.push(d)
      else if(opt?.scope==='office') (opt.kind==='documented'?direct:directory).push(d)
    }
    const total=direct.length+directory.length+excluded.length
    return total?[{id,label,direct,directory,excluded,total}]:[]
  }).sort((a,b)=>b.total-a.total)
  const tagged=(...tags:string[])=>dots.filter(d=>d.row.office.profile?.notes?.some(n=>n.scope==='office'&&tags.some(t=>n.tags.includes(t))))
  return {hours,byHour,products,conflict:dots.filter(d=>d.row.office.profile?.paymentConflict),
    walkIn:tagged('walk_ins'),newPatients:tagged('new_patients'),emergency:tagged('emergency'),
    multilingual:tagged('language','multilingual','spanish','polish','russian','arabic','korean'),
    spanish:tagged('spanish'),clinics:tagged('community_clinic','fqhc'),payment:tagged('no_medicaid','no_hmo','no_adult_medicaid')}
}

export function staffing(dots:Dot[]) {
  const solo:Dot[]=[],one:Dot[]=[],mid:Dot[]=[],large:Dot[]=[],linked:Dot[]=[],different:Dot[]=[]
  const ids=new Set<string>()
  for(const d of dots) {
    const {names:n,office,facts}=d.row
    if(n===1)one.push(d)
    if(n===2||n===3)mid.push(d)
    if(n>=4)large.push(d)
    const stated=facts.get('solo')
    if(stated?.kind==='documented'&&stated.scope==='office')solo.push(d)
    // Use public, unsuppressed plan data only. Legacy provider associations
    // have no schedule or active-office guarantee and stay out of this count.
    const p=office.profile
    if(p?.paymentConflict||!p?.listings?.length||!p.dentists?.length)continue
    linked.push(d)
    for(const id of p.dentists)ids.add(id)
    if(n&&n!==p.dentists.length)different.push(d)
  }
  return {solo,one,mid,large,linked,total:ids.size,different}
}
