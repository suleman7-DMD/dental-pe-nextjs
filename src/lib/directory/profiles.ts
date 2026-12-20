import { safeWebsite } from './contact'

export const TOPICS = {
  contact: 'Confirm before visiting',
  payment: 'Insurance & fees',
  access: 'Payment options',
  team: 'Practice type',
  affiliation: 'Affiliation',
  history: 'Practice history',
  facility: 'Building permit',
  work: 'Careers',
  language: 'Languages',
  hours: 'Office hours',
  care: 'Patient care',
  technology: 'Technology',
} as const
export type Topic = keyof typeof TOPICS
export const RESOURCE = { jobs:'Careers', team:'Meet the team', payment:'Insurance & fees', plan:'Membership' } as const
export type Resource = keyof typeof RESOURCE
export type Scope = 'office' | 'practice'
export interface ProfileNote {
  kind: Topic
  tags: string[]
  scope: Scope
  text: string
  date: string
  link: string
  method?: 'website'
}

export const PLAN_TYPES = {
  children:'Children’s Medicaid / CHIP',
  dual:'Medicare & Medicaid',
  exchange:'Marketplace',
  medicaid:'Medicaid',
  medicare:'Medicare',
  network:'Dental network',
} as const
type PlanType = keyof typeof PLAN_TYPES
export type Plan = { product:string; label:string; kind:PlanType; date:string; link:string }
export type PlanIndex = Record<string, Plan>
export type Listing = {ref:string; page?:number; checked?:string}
export type Roster = { count:number; link:string; scope:Scope; date:string }
export type PatientLinks = { date:string; links:Partial<Record<Resource,string>> }
export interface PlanStatement {
  product: string
  scope: 'office'
  status: 'in_network' | 'out_of_network'
  link: string
  date: string
  text: string
}
export interface Profile {
  planStatements?: PlanStatement[]
  listings?: Listing[]
  dentists?: string[]
  resources?: PatientLinks
  roster?: Roster
  notes?: ProfileNote[]
  paymentConflict?: boolean
}

// In older editions a solo tag could apply to just one treatment. Keep
// team evidence consistent across the finder, directory and drive areas.
export function explicitSolo(n: ProfileNote) {
  return n.kind==='team' && n.scope==='office' && n.tags.includes('solo') &&
    /\b(?:solo (?:practice|office|dentist|practitioner)|(?:single|one)[- ]dentist (?:office|practice))\b/i.test(n.text)
}

/** Shared evidence flags for search, drive areas and saved comparisons. */
export function profileSignals(profile?: Profile) {
  const signals = new Map<string,Scope>()
  const add = (id:string, scope:Scope = 'office') => signals.set(id,scope)
  if (profile?.notes?.length) add('notes')
  if (profile?.planStatements?.length) add('payment')
  for (const n of profile?.notes ?? []) {
    if (n.kind === 'payment' || n.kind === 'history') add(n.kind,n.scope)
    for (const t of n.tags) {
      if (t === 'solo' && !explicitSolo(n)) continue
      if (t === 'affiliation' && n.tags.some(tag => ['fqhc','fqhc_look_alike','community_clinic'].includes(tag)) && !n.tags.includes('dso')) continue
      add(t,n.scope)
      if (['medicaid','kids_medicaid','adult_medicaid'].includes(t)) add('medicaid_mentioned',n.scope)
    }
  }
  if (profile?.resources?.links.jobs) add('jobs','practice')
  if (profile?.resources?.links.team) add('team_link','practice')
  if (profile?.roster?.scope === 'office') {
    if (profile.roster.count >= 2) add('roster2')
    if (profile.roster.count >= 4) add('roster4')
  }
  return signals
}

const TTL: Record<Topic,number> = {
  contact:365,
  payment:120, access:180, care:90, work:60, hours:120, history:730,
  facility:730, affiliation:180, team:365, language:365, technology:365,
}
function recent(date: string, today: string, days: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const then = Date.parse(date)
  const elapsed = Date.parse(today.slice(0,10)) - then
  return elapsed >= 0 && elapsed <= days * 86_400_000 && new Date(then).toISOString().slice(0,10) === date
}

function publicLink(url: string) {
  return typeof url === 'string' && url.startsWith('https://') && Boolean(safeWebsite(url))
}

function sameSite(url: string, office?: string | null) {
  if (!office || !publicLink(url) || !safeWebsite(office)) return false
  const domain = (link:string) => new URL(link).hostname.replace(/^www\./,'')
  return domain(url) === domain(safeWebsite(office)!)
}

export function currentPlans(input: PlanIndex = {}, today: string) {
  const result: PlanIndex = {}
  for (const [key, entry] of Object.entries(input)) {
    const { product, kind, label, link, date } = entry
    if (!/^[A-Za-z0-9_]{1,45}$/.test(key) || !/^[a-z0-9_]{1,45}$/.test(product) ||
      !label || !Object.hasOwn(PLAN_TYPES, kind) || !publicLink(link)) continue
    if (!recent(date, today, ['exchange','network','children'].includes(kind) ? 45 : 120)) continue
    if (kind !== 'network' && kind !== 'children' && date.slice(0,4) !== today.slice(0,4)) continue
    result[key] = { product, kind, label, link, date }
  }
  return result
}

function publicNote(n: ProfileNote, today: string, website?: string | null) {
  const { kind, tags, scope, text, date, link, method } = n
  if (!Object.hasOwn(TOPICS,kind) || !['office','practice'].includes(scope) ||
    (kind === 'contact' && (scope !== 'office' || method !== undefined)) ||
    !Array.isArray(tags) || !tags.length || !tags.every(t => typeof t === 'string' && /^[a-z_]{1,32}$/.test(t)) ||
    typeof text !== 'string' || !text.trim() || text.length > 360 || /https?:\/\/|[<>@]/i.test(text) ||
    (method !== undefined && (method !== 'website' || scope !== 'office' || !sameSite(link,website))) ||
    !publicLink(link) || !recent(date,today,method ? 45 : kind==='technology' && tags.includes('equipment') ? 120 : TTL[kind])) return []
  return [{ kind,tags,scope,text,date,link,method }]
}

function conflicts(tags:Set<string>, plan:Plan) {
  if (tags.has('insurance_free') || tags.has('nonparticipant') || tags.has('out_of_network')) return true
  if (tags.has('no_medicaid') && ['medicaid','children','dual'].includes(plan.kind)) return true
  if (tags.has('no_adult_medicaid') && ['medicaid','dual'].includes(plan.kind)) return true
  return tags.has('no_hmo') && /\bHMO\b/.test(plan.label)
}

// Every note is time-limited even when the last successful edition is still live.
// A plan match is not proof of participation. Do not use it as a positive filter
// or a payer claim when an office policy rules it out.
export function activeProfile(input: Profile | undefined, plans: PlanIndex, today: string,
  website?: string | null): Profile | undefined {
  if (!input) return
  const profile: Profile = {}
  const notes = input.notes?.flatMap(n => publicNote(n,today,website)) ?? []
  if (notes.length) profile.notes = notes
  const policy = new Set(notes.filter(n => n.kind === 'payment').flatMap(n => n.tags))
  const known = new Map(Object.values(plans).map(p => [p.product,p]))
  const byProduct = new Map<string, PlanStatement>()
  const hidden = new Set<string>()
  for (const item of Array.isArray(input.planStatements) ? input.planStatements : []) {
    if (!item || item.scope !== 'office' || !known.has(item.product) ||
      !['in_network','out_of_network'].includes(item.status) || !publicLink(item.link) ||
      !recent(item.date,today,120) || typeof item.text !== 'string' || !item.text.trim() ||
      item.text.length > 360 || /https?:\/\/|[<>@]/i.test(item.text)) continue
    const {product,status,link,date,text} = item
    const other = byProduct.get(product)
    if ((other && other.status !== status) || (status === 'in_network' && conflicts(policy,known.get(product)!))) {
      hidden.add(product)
      profile.paymentConflict = true
    }
    if (!other || other.date < date) byProduct.set(product,{product,scope:'office',status,link,date,text})
  }
  const assertions = [...byProduct.values()].filter(p => !hidden.has(p.product))
  if (assertions.length) profile.planStatements = assertions
  const products = new Set<string>()
  const listings: Listing[] = []
  let directory = false
  for (const {ref,page,checked} of input.listings ?? []) {
    if (!Object.hasOwn(plans,ref)) continue
    const plan = plans[ref]
    if (products.has(plan.product)) continue
    if (plan.kind === 'children') {
      if (!checked || !recent(checked,today,120)) continue
    } else if (plan.kind !== 'network' && plan.kind !== 'exchange') {
      if (!page || !Number.isInteger(page) || page < 1 || page > 9999) continue
    }
    products.add(plan.product)
    if (plan.kind === 'network') directory = true
    if (conflicts(policy,plan) || hidden.has(plan.product) || byProduct.get(plan.product)?.status === 'out_of_network') profile.paymentConflict = true
    else listings.push(plan.kind === 'children' ? {ref,checked} : page ? {ref,page} : {ref})
  }
  if (listings.length) profile.listings = listings
  if (directory && input.dentists?.length && input.dentists.every(n => /^\d{10}$/.test(n))) {
    profile.dentists = Array.from(new Set(input.dentists))
  }
  if (input.resources && recent(input.resources.date,today,45)) {
    const links: PatientLinks['links'] = {}
    for (const k of Object.keys(RESOURCE) as Resource[]) {
      const url = input.resources.links[k]
      if (url && sameSite(url,website)) links[k] = url
    }
    if (Object.keys(links).length) profile.resources = { date:input.resources.date, links }
  }
  if (input.roster) {
    const {date,count,scope,link} = input.roster
    if (recent(date,today,45) && sameSite(link,website) && Number.isInteger(count) &&
      count >= 1 && count <= 60 && ['office','practice'].includes(scope)) profile.roster = {date,count,scope,link}
  }
  return Object.keys(profile).length ? profile : undefined
}

export function planEvidence(profile:Profile | undefined, plans:PlanIndex = {}) {
  return (profile?.listings ?? []).flatMap(({ref,page,checked}) => {
    const p = plans[ref]
    return p ? [{...p, date: checked || p.date, page, link: page ? p.link + '#page=' + page : p.link}] : []
  })
}
