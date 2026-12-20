import { officeIndex, type SearchRecord } from '../directory/filters'
import { building, safeWebsite } from '../directory/explore'
import { mapIssue, type LiveOffice } from '../directory/live-directory'
import { PLAN_TYPES, explicitSolo, planEvidence, type PlanIndex, type ProfileNote, type Scope } from '../directory/profiles'
import { getOfficeCoordinates } from '../utils/directory-visibility'
import { dentistRole, primaryRole, roleFilters, type Role } from './roles'

export const practiceTypes = [
  ['independent', 'Independent', 'Only an explicit independence statement qualifies. Private or dentist ownership alone is a lead.'],
  ['multi_dentist', 'Multiple dentists here', 'A team statement about this location. A roster can include visiting dentists.'],
  ['owner_associate', 'Owner + associate', 'An owner and an associate named at this office. Two names alone do not establish their roles.'],
  ['mentorship', 'Dentist mentorship', 'Explicit mentoring for dentists. Group programs are leads. Ask who supervises your work on each shift.'],
  ['new_grad', 'New grads welcome', 'Office dentist ad explicitly invites new graduates. Confirm start date and eligibility for 2027.'],
  ['partnership_path', 'Partnership or buy-in', 'Advertised path to equity. A group program is a lead. Check the buy-in terms and whether this site is available.'],
  ['solo', 'Solo dentist', 'Only an explicit solo practice statement. One name or one procedure is a lead.'],
  ['fqhc', 'FQHC', 'Federally qualified health centers, including designated look-alikes. Community care and sliding fees alone are leads.'],
  ['affiliated', 'Support or group affiliation', 'A named affiliation or support relationship. The legal owner may be different.'],
  ['local_support', 'Locally branded DSO', 'Local branding with documented DSO support. Confirm the business relationship.'],
  ['national_brand', 'National brand', 'A national brand statement or an identifiable Aspen Dental office. Check ownership separately.'],
  ['dentist_group', 'Dentist-owned group', 'Look for ownership of the group itself. Individual practices may be owned separately.'],
  ['community_group', 'FQHC or affiliation', 'Either a documented FQHC or a named affiliation. Each office counts once.'],
  ['dso', 'DSO support', 'Documented business or administrative support. Ownership is separate.'],
  ['dentist_owned', 'Dentist-owned', 'May include a supported office.'],
  ['private', 'Private practice', 'An explicit description of private practice or ownership.'],
  ['family_owned', 'Family-owned', 'Family ownership does not establish independence.'],
  ['single_site', 'One location', 'The practice must state that it has one site.'],
  ['multi_site', 'Multiple locations', 'A shared website alone is a lead.'],
  ['fqhc_look_alike', 'FQHC look-alike', 'A separately documented look-alike designation. Check the specific program requirements.'],
  ['community_clinic', 'Community clinic', 'Community care without assuming FQHC status.'],
  ['roster2', '2+ names on the office page', 'Includes possible visiting dentists. Shared group rosters do not qualify.'],
  ['roster4', '4+ names on the office page', 'Four or more names on one office page. Schedules and roles can differ.'],
  ['dentist_role', 'Dentist role mentioned', 'A dated reference to a dentist role. Confirm availability at this location.'],
  ...roleFilters,
  ['daily_minimum', 'Daily minimum', 'A dentist ad mentions a daily floor, potentially for a limited period. Check the amount, duration and any clawback.'],
  ['grad_campaign', 'Past graduate recruiting', 'A previous dentist ad named a graduating class. Check newer listings separately.'],
  ['saturday', 'Saturday hours', 'May include select or alternating Saturdays. Check the treating dentist’s schedule.'],
  ['sunday', 'Sunday hours', 'Advertised office hours. Check the dentist’s schedule separately.'],
  ['evening', 'Evening hours', 'Evidence of evening availability. Confirm specific shifts.'],
  ['walk_ins', 'Walk-ins', 'Advertised walk-in care. Confirm how emergency cases are distributed.'],
  ['same_day', 'Same-day restorations', 'Practice statement about same-day dentistry. Check the procedure and available equipment.'],
  ['cbct', 'CBCT mentioned', 'Explicit practice statement. A device registration alone cannot establish clinical use or training.'],
  ['equipment', 'Illinois X-ray registration', 'Registered dental equipment at a matched office. Counts cannot establish chairs, services or patient volume.'],
  ['jobs', 'Careers page', 'A place to check for openings. Some pages cover an entire group.'],
  ['operatories', 'Treatment rooms mentioned', 'Read the source to distinguish installed rooms from planned capacity. Neither establishes patient volume.'],
  ['workload', 'Workload mentioned', 'Check the period, unit and whether the number is observed or advertised.'],
  ['transition', 'Practice transition', 'A historical transition. Check directly for any current opportunities.'],
] as const

export const paymentTypes = [
  ['fee_for_service', 'Fee for service', 'Billing method only. A practice can also participate in insurance networks.'],
  ['out_of_network', 'Out of network', 'An explicit policy. Filing claims alone does not establish network status.'],
  ['ppo', 'PPO mentioned', 'Confirm the specific product and network.'],
  ['network', 'In-network plans mentioned', 'Check the network and dentist. Plans can vary across a group.'],
  ['claims', 'Claims assistance', 'Filing claims is compatible with being outside a network. Check how benefits are assigned.'],
  ['delta_ppo', 'Delta Dental PPO named', 'A reviewed statement about this product. Delta Premier and form choices are separate. Confirm network status.'],
  ['medicare_advantage', 'Medicare Advantage', 'An advertised policy names Medicare Advantage dental coverage. Confirm the exact plan.'],
  ['dmo', 'DMO named', 'Practice lists a DMO product. Check restrictions and whether a primary office must be selected.'],
  ['hmo', 'HMO mentioned', 'Positive HMO mention. Check the plan and age limits.'],
  ['medicaid_mentioned', 'Medicaid mentioned', 'Age limits and eligibility can vary.'],
  ['adult_medicaid', 'Medicaid for adults', 'An adult policy statement. Confirm individual coverage.'],
  ['kids_medicaid', 'Medicaid for children', 'A child policy statement. Check age limits directly.'],
  ['no_medicaid', 'Excludes Medicaid', 'Explicit policy excluding Medicaid.'],
  ['no_hmo', 'Excludes HMOs', 'Explicit policy excluding HMOs.'],
  ['medicare', 'Medicare mentioned', 'Confirm the specific product.'],
  ['membership', 'Membership plan', 'A membership or dental savings program.'],
  ['sliding_fee', 'Sliding fees', 'Check eligibility with the clinic.'],
  ['self_pay', 'Self-pay mentioned', 'Offices can accept both self-pay and insurance.'],
  ['no_adult_medicaid', 'Excludes adult Medicaid', 'Adult policy only. Ask separately about children.'],
] as const

export type Criterion = { id: string; label: string; help: string; group: 'practice' | 'payment' | 'plan' }
export function criteria(plans: PlanIndex): Criterion[] {
  const products = new Map<string, string>()
  for (const p of Object.values(plans)) {
    const suffix = p.kind === 'network' ? '' : ' · ' + PLAN_TYPES[p.kind]
    products.set('plan_' + p.product, p.label + suffix)
  }
  return [
    ...practiceTypes.map(([id, label, help]) => ({id, label, help, group: 'practice' as const})),
    ...paymentTypes.map(([id, label, help]) => ({id, label, help, group: 'payment' as const})),
    ...[...products].sort((a,b) => a[1].localeCompare(b[1])).map(([id, label]) => ({id, label, group: 'plan' as const,
      help: 'An insurer listing is a lead for a particular dentist and product. Confirm participation with the office.'})),
  ]
}

export interface Finding {
  label: string
  detail: string
  kind: 'documented' | 'lead'
  scope: Scope
  url?: string
  date?: string
}
export interface Prospect extends SearchRecord {
  id: string
  zip: string
  point?: [number, number]
  facts: Map<string, Finding>
  contact?: ProfileNote
  work?: ProfileNote
  roleInfo?: Role
  names: number
  shared: number
  sharedBuilding: number
  strong: boolean
  jobs?: string
}

const labels = new Map<string, string>([...practiceTypes, ...paymentTypes].map(([k, label]) => [k, label]))
const paymentKeys = new Set<string>(paymentTypes.map(([id]) => id))
const ownership = ['private','independent','family_owned','dentist_owned']
function domain(p: LiveOffice) {
  const link = safeWebsite(p.website)
  return link ? new URL(link).hostname.replace(/^www\./, '') : undefined
}

function factsFor(entry: SearchRecord, plans: PlanIndex, shared: number) {
  const facts = new Map<string, Finding>()
  const {office, name} = entry
  const profile = office.profile
  const notes = profile?.notes || []
  const roleInfo = primaryRole(notes)
  function put(id: string, f: Finding) {
    // A direct, location-specific statement outranks a shared statement. No
    // number of weaker sources can upgrade an inference into a documented fact.
    const priority = (v: Finding) => (v.kind === 'documented' ? 2 : 0) + Number(v.scope === 'office')
    const old = facts.get(id)
    if (!old || priority(old) < priority(f)) facts.set(id, f)
  }
  function note(id: string, n: ProfileNote, label = labels.get(id) || id, lead = false) {
    put(id, {kind: lead ? 'lead' : 'documented', scope:n.scope, label, detail:n.text, date:n.date, url:n.link})
  }
  const lead = (id: string, base: Finding, label: string) => put(id, {...base, kind:'lead', label})
  const reported = (id: string) => facts.get(id)?.kind === 'documented'
  const copy = (id: string, from: string) => {
    const f = facts.get(from)
    if (f) put(id, f)
  }
  for (const n of notes) {
    const has = (tag: string) => n.tags.includes(tag)
    const officeScope = n.scope === 'office'
    if (n.kind === 'payment' || n.kind === 'access') {
      for (const key of n.tags) if (paymentKeys.has(key)) {
        const specific = ['delta_ppo','dmo','medicare_advantage'].includes(key)
        if (!specific || !n.method) note(key, n, labels.get(key), specific && !officeScope)
      }
      if (['medicaid','adult_medicaid','kids_medicaid'].some(has)) note('medicaid_mentioned', n)
      if (has('community')) note('community_clinic', n, 'Community services', true)
    }
    if (n.kind === 'work' && !n.method) {
      if (has('careers') && !dentistRole(n)) note('dentist_role', n, 'Recruitment history or careers page', true)
      if (has('mentorship') && has('training')) note('mentorship', n, officeScope ? 'Dentist mentorship' : 'Group mentoring', !officeScope)
      if (has('partnership_path') && (has('careers') || dentistRole(n))) {
        note('partnership_path', n, officeScope ? 'Partnership or buy-in' : 'Group partnership program', !officeScope)
      }
      if (officeScope && roleInfo?.source === n) {
        for (const id of ['daily_minimum','new_grad']) if (has(id)) note(id, n)
      }
    }
    if (n.kind === 'history' && officeScope && !n.method && has('recruiting_history') && has('grad_campaign')) {
      note('grad_campaign', n)
    }
    if (n.kind === 'hours') for (const id of ['saturday','sunday','evening']) {
      if (has(id)) note(id, n, labels.get(id), !officeScope)
    }
    if (n.kind === 'care' && has('walk_ins')) note('walk_ins', n, labels.get('walk_ins'), !officeScope)
    if (n.kind === 'technology') for (const id of ['equipment','cbct','same_day']) {
      if (has(id)) note(id, n, labels.get(id), !officeScope)
    }
    if (dentistRole(n) && (!officeScope || roleInfo?.source === n)) {
      note('dentist_role', n, 'Dentist role mentioned', !officeScope)
      if (officeScope && roleInfo && !roleInfo.file) {
        if (roleInfo.kind === 'associate') note('associate_role', n, 'Associate role')
        if (roleInfo.kind === 'lead dentist') note('lead_role', n, 'Lead dentist role')
        if (roleInfo.schedule === 'Full-time') note('full_time_role', n, 'Full-time role')
        if (roleInfo.schedule === 'Part-time') note('part_time_role', n, 'Part-time role')
      }
    }
    if (n.kind === 'work' || n.kind === 'facility') {
      for (const tag of ['operatories','workload']) if (has(tag)) note(tag,n,labels.get(tag),!officeScope)
    }
    if (n.kind === 'history' && has('transition')) note('transition',n)
    if (n.kind !== 'team' && n.kind !== 'affiliation') continue
    for (const key of [...ownership,'group','multi_site','single_site','community_clinic','national_brand']) {
      if (has(key)) note(key, n)
    }
    if (has('dentist_owned_group') || (has('dentist_owned') && /describes its (?:network of offices|group) as dentist[- ]owned\b/i.test(n.text))) {
      note('dentist_group', n)
    }
    for (const key of ['fqhc_look_alike','multi_dentist','owner_associate']) {
      if (has(key)) note(key, n, labels.get(key), !officeScope)
    }
    if (has('multi_dentist') && /\bdentist[- ]owner and an associate dentist\b/i.test(n.text)) {
      note('owner_associate', n, 'Owner + associate', !officeScope)
    }
    if (has('solo')) {
      const explicit = explicitSolo(n)
      note('solo', n, explicit ? 'Solo practice' : 'One dentist described', !explicit)
    }
    if (has('fqhc_look_alike')) note('fqhc',n,'FQHC look-alike',!officeScope)
    else if (has('fqhc')) note('fqhc',n,'FQHC',!officeScope)
    if (has('affiliation') && !has('fqhc') && !has('fqhc_look_alike') && !has('community_clinic')) note('affiliated', n, 'Named affiliation', !officeScope)
    if (has('dso') || has('local_dso') || (has('group') && /provides business and administrative support/i.test(n.text))) {
      note('affiliated', n, 'Support documented')
      note('dso', n, 'DSO support')
    }
    if (has('local_brand') || has('local_dso')) note('local_brand', n, 'Local branding')
    if (/\b(?:multiple locations|network of offices)\b/i.test(n.text) ||
      (has('group') && /\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten) locations\b/i.test(n.text))) note('multi_site', n)
  }

  const home = safeWebsite(office.website) || undefined
  const nameSignal = (label: string, detail: string): Finding => ({label, detail, scope:'office', kind:'lead', url:home})
  if (/^Aspen Dental\b/i.test(name)) {
    put('national_brand', {...nameSignal('Aspen Dental', 'Aspen Dental appears in the published office name. Verify support and ownership separately.'), kind:'documented'})
  }
  if (/\b(?:community health|health cent(?:er|re)|health clinic|public health|county health|community clinic|fqhc|federally qualified)\b/i.test(name)) {
    put('community_clinic', nameSignal('Clinic name', 'The office name suggests a health center. Confirm dental services and federal status.'))
  }
  if (shared > 1) {
    const sharedSite = nameSignal('Shared site', 'The website domain appears at ' + shared + ' different buildings. Confirm any relationship directly.')
    put('multi_site', sharedSite)
    put('affiliated', sharedSite)
  }
  if (reported('fqhc')) copy('community_clinic', 'fqhc')
  if (facts.has('community_clinic')) lead('fqhc', facts.get('community_clinic')!, 'Check federal status')
  if (reported('sliding_fee')) {
    lead('fqhc', facts.get('sliding_fee')!, 'Sliding fees')
    lead('community_clinic', facts.get('sliding_fee')!, 'Sliding fees')
  }
  if (reported('local_brand') && reported('dso')) put('local_support', {...facts.get('dso')!, label:'Local brand with DSO support'})
  else if (reported('affiliated') && !reported('national_brand')) lead('local_support', facts.get('affiliated')!, 'Check brand & support')
  if (reported('group')) lead('affiliated', facts.get('group')!, 'Group mentioned')
  for (const key of ['affiliated','fqhc']) copy('community_group', key)
  if (!reported('affiliated') && !reported('group') && !reported('national_brand')) {
    for (const key of ['private','family_owned','dentist_owned']) {
      if (reported(key)) lead('independent', facts.get(key)!, facts.get(key)!.label)
    }
  }
  if (reported('dentist_owned') && !reported('dentist_group')) {
    const f = facts.get('dentist_owned')!
    if (reported('group') || reported('multi_site')) lead('dentist_group', f, 'Check group ownership')
    else if (facts.has('multi_site')) lead('dentist_group', f, 'Dentist-owned, shared site')
  }
  if (reported('owner_associate')) copy('multi_dentist', 'owner_associate')
  const roster = profile?.roster
  const names = roster?.scope === 'office' ? roster.count : 0
  if (roster && names) {
    const list: Finding = {scope:'office', kind:'documented', label:names + (names === 1 ? ' name on office page' : ' names on office page'),
      detail:'A single location page can include visiting dentists or omit staff. Confirm roles and schedules.', date:roster.date, url:roster.link}
    if (names === 1 && !reported('multi_dentist')) lead('solo', list, list.label)
    if (names >= 2) {
      put('roster2', list)
      if (names >= 4) put('roster4', list)
      lead('multi_dentist', list, list.label)
      if (names === 2) lead('owner_associate', list, 'Two names, roles unknown')
    }
  }
  if (profile?.resources?.links.jobs) {
    put('jobs', {scope:'practice', kind:'documented', label:'Careers page', detail:'Check which roles and locations are current.',
      url:profile.resources.links.jobs, date:profile.resources.date})
  }
  if (facts.has('jobs')) lead('dentist_role', facts.get('jobs')!, 'Careers page')
  // Use the public projection after its policy-conflict exclusions. Never
  // resurrect a suppressed listing from provider IDs or proof sources.
  for (const statement of profile?.planStatements || []) {
    const plan = Object.values(plans).find(p => p.product === statement.product)
    if (!plan) continue
    const active = statement.status === 'in_network'
    const evidence: Finding = {scope:'office', kind:'documented', detail:statement.text, date:statement.date, url:statement.link,
      label:plan.label + (active ? ' in network' : ' out of network')}
    if (active) {
      put('network', evidence)
      put('plan_' + plan.product, evidence)
    } else {
      // An exclusion for a single product is not a practice-wide policy.
      put('excluded_plan_' + plan.product, evidence)
    }
  }
  for (const plan of planEvidence(profile, plans)) {
    put('plan_' + plan.product, {kind:'lead', scope:'office', label:plan.label + ' listing', url:plan.link, date:plan.date,
      detail:'A dentist appears at this contact in a plan directory. Ask about this product and location.'})
  }
  return {facts, names, roleInfo}
}

/** One row per location, regardless of the number of dentists, sources or matches. */
export function prospects(offices: LiveOffice[], plans: PlanIndex = {}): Prospect[] {
  const unique = new Map(offices.filter(p => p.location_id && p.zip && p.web_check?.effect !== 'removed').map(p => [p.location_id!, p]))
  const domains = new Map<string, Set<string>>(), buildings = new Map<string, number>()
  for (const p of unique.values()) {
    const key = building(p), site = domain(p)
    buildings.set(key, (buildings.get(key) || 0) + 1)
    if (!site) continue
    if (!domains.has(site)) domains.set(site, new Set())
    domains.get(site)!.add(key)
  }
  return [...unique.values()].map(office => {
    const row = officeIndex(office, plans)
    const shared = domains.get(domain(office) || '')?.size || 0
    const {facts, names, roleInfo} = factsFor(row, plans, shared)
    const xy = !mapIssue(office) && getOfficeCoordinates(office)
    const notes = office.profile?.notes ?? []
    return {...row, id:office.location_id!, zip:office.zip!, point:xy ? [xy.lon, xy.lat] : undefined, facts, names, shared,
      sharedBuilding:buildings.get(building(office)) ?? 1, contact:notes.find(n => n.kind === 'contact'),
      roleInfo, work:roleInfo?.source || notes.find(n => n.kind === 'work'), jobs:office.profile?.resources?.links.jobs,
      strong:office.proof?.grade === 'direct' || office.proof?.grade === 'reviewed'}
  })
}
