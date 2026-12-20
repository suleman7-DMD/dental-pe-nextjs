import { activeProfile, currentPlans, type Profile, type PlanIndex } from './profiles'
import { removalSummary } from './archive'
import type { LiveOffice, DirectorySnapshot } from './live-directory'
import type { DirectoryWebCheck } from '@/lib/supabase/queries/directory-web-checks'
import { freshChecks, reconsider } from './updates'
import { contactPhone, safeWebsite } from './contact'

export const GRADES = ['direct', 'reviewed', 'supported'] as const
export type Grade = typeof GRADES[number]
export const GRADE: Record<Grade, { label: string; color: string; description: string }> = {
  direct: { label: 'Office website', color: '#006D5D', description: 'The practice website connects this office to its phone and address. The review also found evidence of general dental care.' },
  reviewed: { label: 'Reviewed', color: '#325F9F', description: 'An individual review supported general dental care. Current sources corroborate the office contact. Some details could not be matched on the office website.' },
  supported: { label: 'Records match', color: '#935A09', description: 'Separate sources agree on the location, contact and general dentistry. Call to confirm before visiting.' },
}
export const GEO = {
  cook_county: 'Cook County address point',
  lake_county: 'Lake County structure address',
  kane_county: 'Kane County address point',
  will_county: 'Will County address point',
  dupage_county: 'DuPage County address point (preliminary)',
  county_variant: 'Estimated from a county address variant and a nearby match',
  county_point: 'County address point',
  city_estimate: 'Estimated from a city business address',
  building_estimate: 'Estimated from a campus map and building footprint',
  parcel_estimate: 'Estimated from a county parcel',
  national_address: 'National Address Database point',
  national_unit: 'National Address Database suite match',
  map_variant: 'Estimated from a reviewed alternate address',
  national_variant: 'Estimated from an address variant',
  census_range: 'Estimated from a Census street range',
  business_estimate: 'Estimated from corroborating business listings',
  site_estimate: 'Estimated from the practice website and a second location record',
} as const
export type Precision = keyof typeof GEO
export const SOURCE = {
  site: 'Office website', review: 'Individual review', iema: 'Illinois facility registry',
  bcbsil: 'BCBS Illinois dental network', dominion: 'Dominion dental network', nppes: 'Federal NPI registry',
} as const
export type EvidenceSource = keyof typeof SOURCE
export interface OfficeProof {
  grade: Grade
  rule: string
  sources: Partial<Record<EvidenceSource, string>>
  facility?: string
  npi?: string
  legacy?: string
  legacyDetail?: boolean
  priorCheck?: string | null
  links?: string[]
  note?: string
}
export interface OfficeData extends OfficeProof {
  id: string
  name: string
  address: string
  city: string
  zip: string
  phone: string
  website: string | null
  geo: {lat: number; lon: number; source: Precision} | null
  network?: string
  tier?: string
  established?: number
  clinicians?: string[]
  profile?: Profile
}
export const REVIEW_GROUPS = {
  evidence: 'Promising leads',
  conflict: 'Conflicting records',
  unconfirmed: 'Limited evidence',
  overlap: 'Possible duplicates',
} as const
export const SIGNALS = {
  site:'Website', facility:'Facility', general_npi:'General practice NPI', dental_plan:'Dental plan',
  listing:'Business listing', different_contact:'Another phone',
} as const
export interface ReviewLead {
  id: string
  zip: string
  name?: string
  address?: string
  source: 'legacy' | 'iema' | 'pilot' | 'lead'
  bucket?: keyof typeof REVIEW_GROUPS
  signals?: (keyof typeof SIGNALS)[]
  reason: string
  match?: string
}
export const POSTAL = { po_box: 'PO Box', unique: 'Unique mailing ZIP' } as const
export type PostalClass = keyof typeof POSTAL
export interface Edition {
  schema: number
  asOf: string
  checks: { count: number; last: string }
  previousRemoved: number
  summary: { total: number; watched: number; nearby: number; mapped: number; represented: number }
  market: {total: number; watched: number; mapped: number; represented: number}
  sources: Record<string, number>
  offices: OfficeData[]
  zips: { zip: string; city: string; facilities: number; leads: number; nearby: boolean; postal?: PostalClass | null }[]
  review: ReviewLead[]
  plans?: PlanIndex
}
export const REASONS: Record<string, string> = {
  additional_site: 'Check for a missing office',
  stale_listing: 'Only an older listing', gp_unresolved: 'Confirm general care', mixed_specialties: 'Mixed specialties',
  possible_move: 'Possible move or closure', suite_uncertain: 'Check the suite', suite_occupied: 'Same suite, different contact',
  phone_alias: 'Shared phone or address variant', prior_removal: 'Conflicts with a prior removal', building: 'Check individual offices',
  operating_status: 'Check if still operating', listed_only: 'Listing only', needs_review: 'Conflicting information',
  prior_phone_conflict: 'Phone disputed', conflict: 'Conflicting evidence', no_web_evidence: 'No web evidence',
  gp_scope: 'Check general care', expired: 'Review is out of date', new_check: 'New check needs matching',
}

export function shortDate(date?: string | null) {
  if (!date || !Number.isFinite(Date.parse(date))) return 'Date unavailable'
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

export function lastEvidence(p: LiveOffice) {
  return p.web_check?.checked_at || Object.values(p.proof?.sources ?? {}).sort().at(-1) || null
}

export function directions(p: LiveOffice) {
  const address = [p.address, p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address)
}

export function officeLink(p: LiveOffice) {
  return p.proof ? '/directory?office=' + encodeURIComponent(p.location_id!)
    : '/practice/' + encodeURIComponent(p.location_id ?? p.npi)
}

export function estimated(p: LiveOffice) {
  return ['national_variant', 'county_variant', 'map_variant', 'census_geocoder', 'census_range', 'business_estimate',
    'site_estimate', 'city_estimate', 'parcel_estimate', 'building_estimate'].includes(p.coord_source ?? '')
}
export function geoLabel(p: LiveOffice) {
  if (p.coord_source === 'census_geocoder') return GEO.census_range
  return p.coord_source ? GEO[p.coord_source] : p.latitude && p.longitude ? 'Earlier coordinate' : 'No reliable map position'
}

// The private edition also contains linkage fields and research history. Only
// published evidence belongs in search, CSV, browser state and the live API.
function toOffice(d: OfficeData, plans: PlanIndex, day: string): LiveOffice {
  const {id,name,address,city,zip,phone,website,geo,grade,rule,sources,facility,npi,links} = d
  const proof: OfficeProof = {grade,rule,sources,facility,npi,links}
  return {location_id:id, npi:npi ?? '', practice_name:name, doing_business_as:null, provider_last_name:null,
    address,city,state:'IL',zip,phone,website,latitude:geo?.lat ?? null, longitude:geo?.lon ?? null,
    network_id:null, provider_npis:d.clinicians, coord_source:geo?.source, coord_address:geo ? address : undefined,
    proof, profile:activeProfile(d.profile,plans,day,website)}
}

export function validateEdition(data: Edition) {
  const ids = new Set(data.offices.map(d => d.id))
  const zips = new Set(data.zips.map(z => z.zip))
  const watched = new Set(data.zips.filter(z => !z.nearby).map(z => z.zip))
  const core = data.offices.filter(o => watched.has(o.zip))
  if (data.schema !== 1 || !Number.isFinite(Date.parse(data.asOf)) || !Number.isFinite(Date.parse(data.checks.last)) || !data.offices.length ||
    ids.size !== data.summary.total || ids.size !== data.offices.length || zips.size !== data.zips.length ||
    watched.size !== data.summary.watched || watched.size !== data.market.watched ||
    zips.size - watched.size !== data.summary.nearby ||
    new Set(data.offices.map(o => o.zip)).size !== data.summary.represented ||
    new Set(core.map(o => o.zip)).size !== data.market.represented ||
    data.review.some(r => ids.has(r.id) || !zips.has(r.zip) || (r.match && !ids.has(r.match))) ||
    data.zips.reduce((count, z) => count + z.leads, 0) !== data.review.length || core.length !== data.market.total ||
    core.filter(o => o.geo).length !== data.market.mapped ||
    data.offices.filter(o => o.geo).length !== data.summary.mapped ||
    data.offices.some(o => !o.id || !o.name || !contactPhone(o.phone) || !o.address || !o.city || (o.website && !safeWebsite(o.website)) || o.links?.some(url => !safeWebsite(url)) || !zips.has(o.zip) || !GRADES.includes(o.grade) ||
      !Object.keys(o.sources).length || Object.keys(o.sources).some(k => !Object.hasOwn(SOURCE, k)) || o.geo && (!(o.geo.lat > 41 && o.geo.lat < 42.6 &&
        o.geo.lon > -88.9 && o.geo.lon < -87.4) || !Object.hasOwn(GEO, o.geo.source)))) {
    throw new Error('Directory edition failed validation')
  }
}

export function watchedSnapshot(snapshot: DirectorySnapshot): DirectorySnapshot {
  const zips = snapshot.zips.filter(z => !z.nearby)
  if (zips.length === snapshot.zips.length) return snapshot
  const scope = new Set(zips.map(z => z.zip))
  const visible = snapshot.visible.filter(p => scope.has(p.zip ?? ''))
  const ids = new Set(visible.map(p => p.location_id))
  const review = snapshot.review?.filter(r => scope.has(r.zip)).map(r =>
    r.match && !ids.has(r.match) ? {...r, match:undefined} : r)
  return {...snapshot, visible, removed:snapshot.removed.filter(p => scope.has(p.zip ?? '')), review, zips}
}

/**
 * Overlay only checks recorded after the edition. A correction must match a single
 * linked location. A building-level check cannot decide the status of other suites.
 */
export function projectEdition(data: Edition, revision: string, fetchedAt: string, changes: DirectoryWebCheck[]): DirectorySnapshot {
  const plans = currentPlans(data.plans, fetchedAt)
  const review = new Map<string,ReviewLead>()
  for (const {id,zip,source,bucket,signals,reason,match,name,address} of data.review) {
    review.set(id, {id,zip,source,bucket,signals,reason,match,...(source === 'iema' ? {name,address} : {})})
  }
  const newer = freshChecks(data, changes, fetchedAt)
  const latestCheckAt = [...newer.values()].map(c => c.checked_at).sort().at(-1) ?? data.asOf
  const visible: LiveOffice[] = [], removed: LiveOffice[] = []
  const scope = new Map(data.zips.map(z => [z.zip, z.city]))
  const contacts = new Set(data.offices.map(o => o.zip + ':' + o.phone.replace(/\D/g, '')))
  for (const d of data.offices) {
    const office = toOffice(d,plans,fetchedAt)
    const check = d.legacy ? newer.get(d.legacy) : undefined
    if (!check) { visible.push(office); continue }
    newer.delete(check.location_id)
    const result = reconsider(d, office, check, contacts)
    if (result.state === 'update') visible.push(result.office)
    else if (result.state === 'remove') removed.push(removalSummary({...check,location_id:d.id}))
    else {
      if (result.state !== 'hold') visible.push(office)
      if (result.state !== 'keep') review.set(d.id, {id:d.id, zip:d.zip,
        reason:'new_check', source:'legacy', match:result.state === 'flag' ? d.id : undefined})
    }
  }
  for (const c of newer.values()) {
    // An unmatched legacy ID is never a new public office or a deletion.
    if (scope.has(c.zip) && c.effect !== 'removed' && !review.has(c.location_id))
      review.set(c.location_id, {id:c.location_id, zip:c.zip, source:'legacy', reason:'new_check'})
  }
  const published = new Set(visible.map(p => p.location_id))
  const leads = [...review.values()].map(r => r.match && !published.has(r.match) ? {...r, match:undefined} : r)
  const leadsByZip = new Map<string, number>()
  for (const item of leads) leadsByZip.set(item.zip, (leadsByZip.get(item.zip) ?? 0) + 1)
  const zips = data.zips.map(z => ({...z, leads: leadsByZip.get(z.zip) ?? 0}))
  return { visible, removed, zips, fetchedAt, latestCheckAt, plans,
    review: leads, edition: {revision, asOf: data.asOf, sources: data.sources, previousRemoved: data.previousRemoved} }
}
