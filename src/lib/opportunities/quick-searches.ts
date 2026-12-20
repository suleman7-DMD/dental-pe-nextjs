import { countMatches, withRule, type Index, type Preferences, type Times } from './recommend'

export type QuickSearch = { label:string; detail:string; require:string[]; allowLeads?:string[] }
export const quickSearches: QuickSearch[] = [
  {label:'New grads with mentoring', require:['new_grad','mentorship'],
    detail:'Office ads that invite new graduates and offer dentist mentorship. Check start dates.'},
  {label:'Mentoring to investigate', require:['mentorship'], allowLeads:['mentorship'],
    detail:'Includes group mentoring programs. Confirm a local mentor and shared clinical days.'},
  {label:'Future partnership', require:['partnership_path'], allowLeads:['partnership_path'],
    detail:'Dentist ads or group programs describing a path to equity. Terms may be conditional.'},
  {label:'Independent teams', require:['independent','multi_dentist'],
    detail:'An explicit independence statement plus multiple dentists at this office.'},
  {label:'Local brands with DSO support', require:['local_support'],
    detail:'Local names with evidence of administrative support. Legal ownership is separate.'},
  {label:'Fee for service + network', require:['fee_for_service','network'],
    detail:'Both a billing statement and network evidence. A directory listing alone is insufficient.'},
  {label:'Clinical volume in an ad', require:['workload','dentist_role'],
    detail:'Dentist role and reported workload. Check the time period and how cases are allocated.'},
]

// Add requirements. Never discard an exclusion or widen an existing
// documented-only requirement to include a group lead.
export function requireFacts(p:Preferences, required:string[], leads:string[] = []) {
  let next = p
  for (const id of required) {
    const prior = p.rules.find(r => r.id === id)
    if (prior?.mode === 'avoid') return
    const include = leads.includes(id) && (prior?.mode !== 'require' || prior.leads)
    next = withRule(next,id,{mode:'require', leads:include})
  }
  return {...next,matchesOnly:true}
}

export function combinations(index:Index, p:Preferences, times?:Times) {
  return quickSearches.map(item => {
    const next = requireFacts(p,item.require,item.allowLeads)
    const count = next ? countMatches(index,next,times).any : 0
    return {...item,next,count}
  })
}
