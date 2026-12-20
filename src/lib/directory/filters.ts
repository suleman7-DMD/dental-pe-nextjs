import { displayName } from '@/lib/census/display-name'
import { GRADE, GRADES } from './edition'
import { matches, searchText, tokens } from './explore'
import type { LiveOffice } from './live-directory'
import { PLAN_TYPES, type PlanIndex, profileSignals } from './profiles'

export interface Option { id:string; label:string }
export interface Facet { key:string; label:string; hint?:string; options:Option[] }
export type Selection = Record<string, string[]>

const choices = (values:Record<string,string>) => Object.entries(values).map(([id,label]) => ({id,label}))

export function facets(plans: PlanIndex): Facet[] {
  const products = new Map<string,string>()
  for (const item of Object.values(plans)) {
    const suffix = item.kind === 'network' ? '' : ' · ' + PLAN_TYPES[item.kind]
    products.set('plan_' + item.product,item.label + suffix)
  }
  const planOptions = [...products].sort((a,b) => a[1].localeCompare(b[1])).map(([id,label]) => ({id,label}))
  return [
    {key:'fees', label:'Insurance & fees', hint:'Based on office or practice statements. Check network status and age limits directly.',
      options:choices({fee_for_service:'Fee for service', out_of_network:'Out of network', ppo:'PPO mentioned',
        network:'In-network plans mentioned', no_hmo:'Excludes HMOs',
        medicaid_mentioned:'Lists Medicaid', kids_medicaid:'Medicaid for children', adult_medicaid:'Medicaid for adults',
        no_medicaid:'Excludes Medicaid', medicare:'Medicare mentioned', membership:'Membership plan', sliding_fee:'Sliding fees'})},
    {key:'team', label:'Team & practice', hint:'Name counts come from a single office page. They may include visiting dentists. A solo practice must say so explicitly.',
      options:choices({solo:'States it is solo', roster2:'2+ names on office site', roster4:'4+ names on office site',
        private:'Private practice', independent:'Independent', dentist_owned:'Dentist-owned', family_owned:'Family-owned',
        affiliation:'Group affiliation', opened:'Opening date', transition:'Practice transition', moved:'Relocation', permit:'Building permit'})},
    {key:'work',label:'Job search',options:choices({recruitment:'Recruiting mentioned',jobs:'Careers page',team_link:'Team page'})},
    {key:'care',label:'Access & hours',options:choices({saturday:'Saturday hours',sunday:'Sunday hours',evening:'Evening hours',
      new_patients:'New patients', walk_ins:'Walk-ins', emergency:'Emergency care'})},
    {key:'lang',label:'Languages',options:choices({spanish:'Spanish',polish:'Polish',arabic:'Arabic',russian:'Russian',
      korean:'Korean',chinese:'Chinese'})},
    {key:'tech',label:'Technology',options:choices({same_day:'Same-day crowns',cerec:'CEREC',cbct:'CBCT',itero:'iTero',in_house_lab:'In-house lab'})},
    {key:'plan',label:'Plan directories',hint:'These directories list a dentist at this phone and address. A listing does not guarantee coverage or available appointments.',
      options:planOptions},
    {key:'grade',label:'Office evidence',options:GRADES.map(id => ({id,label:GRADE[id].label}))},
    {key:'info',label:'Information available',options:choices({web:'Website',notes:'Practice notes',payment:'Insurance information',history:'Practice history'})},
  ]
}

export function parseSelection(groups: Facet[], params: Pick<URLSearchParams,'get'>): Selection {
  const selected: Selection = {}
  for (const {key,options} of groups) {
    const raw = (params.get(key) || '').split(',')
    if (key === 'info' && params.get('web') === '1') raw.push('web')
    const ids = options.filter(o => raw.includes(o.id)).map(o => o.id)
    if (ids.length) selected[key] = ids
  }
  return selected
}

export function toggleChoice(selection:Selection,key:string,id:string): Selection {
  const next = {...selection}
  const values = next[key] ?? []
  if (!values.includes(id)) next[key] = [...values,id]
  else if (values.length === 1) delete next[key]
  else next[key] = values.filter(t => t !== id)
  return next
}

export function filterParams(groups:Facet[], selection:Selection) {
  return Object.fromEntries(groups.map(g => [g.key,selection[g.key]?.join(',') || null]))
}

export function officeIndex(office: LiveOffice, plans:PlanIndex) {
  const profile = office.profile
  const signals = profileSignals(profile)
  const add = (id:string) => signals.set(id,'office')
  if (office.proof) add(office.proof.grade)
  if (office.website) add('web')
  for (const {ref} of profile?.listings ?? []) {
    if (plans[ref]) add('plan_' + plans[ref].product)
  }
  return {office,name:displayName(office),text:searchText(office),signals}
}
export type SearchRecord = ReturnType<typeof officeIndex>

export function accepts(record:SearchRecord, groups:string[][]) {
  return groups.every(choices => choices.some(id => record.signals.has(id)))
}

export function officeSearch(term:string) {
  const query = tokens(term)
  const zip = query.find(s => /^6\d{4}$/.test(s))
  return (entry:SearchRecord) => (!zip || entry.office.zip === zip) && (!query.length || matches(entry.text,query))
}

export const sorts = {name:'Name',city:'City',zip:'ZIP',address:'Address',evidence:'Evidence',recent:'Recently checked'} as const
export type SortBy = keyof typeof sorts
const collator = new Intl.Collator('en-US',{numeric:true, sensitivity:'base'})
export function byOffice(sort:SortBy,reverse:boolean) {
  return (a:SearchRecord, b:SearchRecord) => {
    let delta = 0
    if (sort === 'zip' || sort === 'city' || sort === 'address') {
      delta = collator.compare(a.office[sort] ?? '',b.office[sort] ?? '')
    } else if (sort === 'evidence') {
      delta = GRADES.indexOf(a.office.proof!.grade) - GRADES.indexOf(b.office.proof!.grade)
    } else if (sort === 'recent') {
      const date = (row:SearchRecord) => Object.values(row.office.proof?.sources ?? {}).sort().at(-1) ?? ''
      delta = date(b).localeCompare(date(a))
    }
    return (delta || collator.compare(a.name,b.name) || collator.compare(a.office.address || '', b.office.address || '')) * (reverse ? -1 : 1)
  }
}

// A short, literal label. Only use signal text that a reader can corroborate in
// the profile. Never treat plan directories as office policy or one name as solo.
const HIGHLIGHTS = choices({
  fee_for_service:'Fee for service',out_of_network:'Out of network',solo:'Solo practice',dentist_owned:'Dentist-owned',
  independent:'Independent',family_owned:'Family-owned',affiliation:'Group affiliation',recruitment:'Recruiting',
  adult_medicaid:'Adult Medicaid',kids_medicaid:'Children’s Medicaid',medicaid:'Lists Medicaid',no_medicaid:'No Medicaid',
  membership:'Membership',sliding_fee:'Sliding fees',jobs:'Careers page',permit:'Permit details',
  opened:'Opening date',transition:'Practice transition',moved:'Relocated',ppo:'PPO mentioned',
  in_house_lab:'In-house lab',same_day:'Same-day crowns',sunday:'Sundays',saturday:'Saturdays',evening:'Evenings',
  spanish:'Spanish',polish:'Polish',arabic:'Arabic',cbct:'CBCT',new_patients:'New patients',
})
export function highlights(entry:SearchRecord, selected:Option[] = [], limit = 2) {
  const result:string[] = []
  const seen = new Set<string>()
  for (const o of [...selected,...HIGHLIGHTS]) {
    const scope = entry.signals.get(o.id)
    if (!scope || seen.has(o.id) || GRADES.some(k => k === o.id) || o.id === 'web' || o.id === 'notes') continue
    const suffix = scope === 'practice' && !['team_link','jobs'].includes(o.id) ? ' (practice)' : ''
    result.push((o.id.startsWith('plan_') ? 'Listed by ' + o.label.split(' · ')[0] : o.label) + suffix)
    seen.add(o.id)
    if (result.length === limit) break
  }
  return result
}
