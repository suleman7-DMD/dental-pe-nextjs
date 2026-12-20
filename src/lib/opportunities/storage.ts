import { center } from './geography'
import { defaults, settings, type Preferences, type Rule } from './recommend'
import { paymentTypes, practiceTypes } from './evidence'
import { readLookedAt, type LookedAt } from '../jobs/brief'

export const KEY = 'chi-opportunity-finder-v1'
export interface SavedSearch {name: string; preferences: Preferences}
export interface Personal {
  prefs: Preferences
  areas: string[]
  searches: SavedSearch[]
  recent: string
  recentJob?: string
  lastArea: string
  review?: LookedAt
}
export const initial: Personal = {prefs:defaults, areas:[], searches:[], recent:'', lastArea:''}
const keys = new Set<string>([...paymentTypes, ...practiceTypes].map(row => row[0]))
function zips(raw: unknown) {
  return Array.isArray(raw) ? [...new Set(raw.filter(z => typeof z === 'string' && /^6\d{4}$/.test(z)))] : []
}
const validLimit = (n: number) => Number.isInteger(n) && n >= 5 && n <= 60
const income = (n: number) => Number.isInteger(n) && n >= 0 && n <= 500000 ? n : 0

// Reconstruct only the public options we support. Expired plan preferences
// remain visible, so an update cannot silently widen a must-have search.
export function readPreferences(raw?: Partial<Preferences>): Preferences {
  const prefs = raw || defaults
  const rules = new Map<string, Rule>()
  if (Array.isArray(prefs.rules)) for (const rule of prefs.rules) {
    if (rule && typeof rule.id === 'string' && (keys.has(rule.id) || /^plan_[a-z0-9_]{1,45}$/.test(rule.id)) &&
      ['prefer','require','avoid'].includes(rule.mode)) rules.set(rule.id, {id:rule.id, mode:rule.mode, leads:rule.leads === true})
  }
  const homes = zips(prefs.homes).filter(z => center(z)).slice(0, 2)
  return {
    rules:[...rules.values()], goal:prefs.goal === 'scout' ? 'scout' : 'job',
    setting:prefs.setting && Object.hasOwn(settings, prefs.setting) ? prefs.setting : 'all',
    homes, home:homes.includes(prefs.home) ? prefs.home! : '',
    minIncome:income(prefs.minIncome!), maxIncome:income(prefs.maxIncome!),
    morning:validLimit(prefs.morning!) ? prefs.morning! : defaults.morning,
    evening:validLimit(prefs.evening!) ? prefs.evening! : defaults.evening,
    stronger:prefs.stronger === true, nearby:prefs.nearby === true, avoidTolls:prefs.avoidTolls === true, newOnly:prefs.newOnly === true,
    shorter:prefs.shorter === true, matchesOnly:prefs.matchesOnly === true,
  }
}

export function readPersonal(serialized: string | null): Personal {
  const value = JSON.parse(serialized || '{}') || {}
  const searches = Array.isArray(value.searches) ? value.searches.flatMap((s: SavedSearch) =>
    s?.name && typeof s.name === 'string' && s.preferences
      ? [{name:s.name.slice(0, 80), preferences:readPreferences(s.preferences)}] : []) : []
  return {prefs:readPreferences(value.prefs), areas:zips(value.areas), searches,review:readLookedAt(value.review),
    recent:typeof value.recent === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(value.recent) ? value.recent : '',
    recentJob:typeof value.recentJob==='string' && /^job-[a-f0-9]{24}$/.test(value.recentJob)?value.recentJob:undefined,
    lastArea:zips([value.lastArea])[0] || ''}
}
