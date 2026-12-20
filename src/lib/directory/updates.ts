import { formatEntityName } from '@/lib/census/display-name'
import type { DirectoryWebCheck } from '@/lib/supabase/queries/directory-web-checks'
import type { Edition, OfficeData } from './edition'
import { contactPhone, exactSite, normalize, safeWebsite } from './contact'
import type { LiveOffice } from './live-directory'
import { applyWebCheck } from './web-checks'

/**
 * Old web validators work on building IDs. A new recording timestamp alone
 * is not a new observation. A bulk republication must leave newer work intact.
 */
export function freshChecks(data: Edition, changes: DirectoryWebCheck[], fetchedAt: string) {
  const byId = new Map<string, DirectoryWebCheck>()
  for (const c of changes) {
    const checked = Date.parse(c.checked_at), time = Date.parse(c.recorded_at ?? '')
    if (!(time > Date.parse(data.checks.last) && checked >= Date.parse(data.asOf) &&
          checked <= Date.parse(fetchedAt) && checked <= time)) continue
    const last = byId.get(c.location_id)
    if (!last || Date.parse(last.checked_at) < checked ||
      (Date.parse(last.checked_at) === checked && Date.parse(last.recorded_at!) < time)) byId.set(c.location_id, c)
  }
  return byId
}

function identifies(office: OfficeData, c: DirectoryWebCheck) {
  const s = c.as_seen
  const address = exactSite(office.address)
  return address && s && c.zip === office.zip && (!s.zip || s.zip === office.zip)
    && address === exactSite(s.address, s.suite) && contactPhone(s.phone) === contactPhone(office.phone)
    && typeof s.name === 'string' && normalize(formatEntityName(s.name)) === normalize(formatEntityName(office.name))
}

function evidence(c: DirectoryWebCheck) {
  if (!Array.isArray(c.evidence)) return []
  return c.evidence.flatMap(e => {
    const url = safeWebsite(e?.url)
    return url?.startsWith('https://') && e?.url?.startsWith('https://') ? [{kind:e.kind, url}] : []
  })
}

function comparable(d: OfficeData, c: DirectoryWebCheck) {
  const day = c.checked_at.slice(0,10)
  return (!d.priorCheck || day > d.priorCheck.slice(0,10)) &&
    (d.rule !== 'manual' || !d.sources.review || day > d.sources.review.slice(0,10))
}

export type Outcome = {state: 'keep' | 'flag' | 'hold'} | {state: 'remove' | 'update'; office: LiveOffice}

export function reconsider(d: OfficeData, office: LiveOffice, check: DirectoryWebCheck,
  contacts: Set<string>): Outcome {
  if (!comparable(d, check)) return {state:'keep'}
  if (!identifies(d, check)) return {state:'flag'}
  const links = evidence(check)
  // No quotes, provisional contacts, or freeform notes from the old queues
  // are included in the public live projection.
  const applied: DirectoryWebCheck = {
    location_id:d.id, zip:d.zip, effect:check.effect, checked_at:check.checked_at, decision:'keep',
    reason:null, duplicate_of:null, gp_scope:check.gp_scope, signals:[], ties_by:[],
    evidence:links, as_seen:{}, observed:{}, note:null,
  }
  if (check.effect === 'removed') {
    if (!links.length || !['moved','closed','specialist_only','nonclinical','home_or_registration','duplicate']
      .includes(check.reason ?? '')) return {state:'flag'}
    return {state:'remove', office:{...office, web_check:applied}}
  }
  if (check.effect === 'no_web_evidence' || check.effect === 'listed_only') return {state:'flag'}
  if (check.effect === 'needs_review') return {state:'hold'}
  if (!['open_verified','open_corrected'].includes(check.effect) || !['gp','mixed'].includes(check.gp_scope ?? '') ||
    !links.some(e => e.kind === 'first_party_site' || e.kind === 'dso_locator')) return {state:'flag'}
  const o = check.observed
  if (!o || !Object.values(o).every(x => x == null || (typeof x === 'string' && x.length < 513))) return {state:'flag'}
  // Only a full rebuild can rematch a move or a suite transfer against other tenants.
  if ((o.zip && o.zip !== d.zip) || ((o.address || o.suite) &&
    exactSite(o.address || d.address, o.suite) !== exactSite(d.address))) return {state:'hold'}
  const updated = applyWebCheck(office, check)
  const number = contactPhone(updated.phone)
  const changedPhone = number !== contactPhone(d.phone)
  const key = d.zip + ':' + number
  if (!number || (changedPhone && contacts.has(key))) return {state:'hold'}
  const changedName = Boolean(updated.doing_business_as && normalize(updated.doing_business_as) !== normalize(d.name))
  const changedIdentity = changedName || changedPhone ||
    check.signals?.some(s => ['successor_practice','practice_sold','rebranded'].includes(s))
  const website = safeWebsite(updated.website)
  const changedSite = Boolean(o.website && updated.website !== d.website)
  if (changedSite && (!website?.startsWith('https://') || !links.some(e =>
    ['first_party_site','dso_locator'].includes(e.kind) && new URL(e.url).hostname === new URL(website).hostname))) {
    return {state:'hold'}
  }
  if (changedIdentity || changedSite) delete updated.profile
  if (changedIdentity) {
    if (changedName) updated.practice_name = updated.doing_business_as
    updated.provider_npis = []
    updated.npi = ''
    updated.network_id = updated.ownership_tier = updated.year_established = null
    if (!changedSite && (changedName || check.signals?.includes('website_wrong_business'))) updated.website = null
  }
  contacts.add(key)
  updated.web_check = applied
  // Preserve the canonical, geocoded representation of the same exact suite.
  updated.address = office.address
  updated.proof = {grade:'reviewed', rule:'live', sources:{review:check.checked_at},
    links:links.map(e => e.url)}
  return {state:'update', office:updated}
}
