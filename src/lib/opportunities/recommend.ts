import { markets, type Market } from '../directory/markets'
import type { DirectorySnapshot } from '../directory/live-directory'
import type { RoadPair } from '../maps/commute'
import { areaName, center, distanceMiles, places, populationDensity, radiusMiles } from './geography'
import { criteria, prospects, type Finding, type Prospect } from './evidence'

export type Goal = 'job' | 'scout'
export type Mode = 'prefer' | 'require' | 'avoid'
export interface Rule { id: string; mode: Mode; leads: boolean }
export const settings = {
  all:'Any setting', urban:'Urban density', suburban:'Suburban density', rural:'More rural',
  city:'Chicago only', suburbs:'Outside Chicago',
}
export interface Preferences {
  goal: Goal
  rules: Rule[]
  setting: keyof typeof settings
  minIncome: number
  maxIncome: number
  nearby: boolean
  stronger: boolean
  newOnly: boolean
  matchesOnly?: boolean
  homes: string[]
  home: string
  morning: number
  evening: number
  avoidTolls: boolean
  shorter: boolean
}
export const defaults: Preferences = {
  goal:'job', rules:[], setting:'all', minIncome:0, maxIncome:0, nearby:false, stronger:false, newOnly:false,
  homes:[], home:'', morning:30, evening:40, avoidTolls:false, shorter:false, matchesOnly:false,
}
export type Times = Map<string, RoadPair>
export type Drives = Record<string, Times | undefined>

export interface Region {
  market: Market
  zip: string
  name: string
  density?: number
  ruralPct?: number
  offices: Prospect[]
  stronger: number
  payment: number
  radius?: { supply: number; population: number; margin: number; coverage: number; ratio?: number }
  supplyFloor?: number
  gap?: string
}

function localMarket(market: Market, offices: Prospect[], rows: Prospect[], scope: Set<string>): Region {
  const {zip, population, populationMargin} = market
  const point = center(zip)
  const circle = places[zip]?.circle
  const stronger = offices.filter(p => p.strong).length
  const region: Region = {market, zip, offices, stronger, name: areaName(market), density:populationDensity(market), ruralPct:places[zip]?.ruralPct,
    payment: offices.filter(p => p.signals.has('payment')).length}
  if (circle?.population && point) {
    const supply = rows.filter(row => row.point && distanceMiles(row.point, point) <= radiusMiles).length
    const tracked = Object.entries(circle.byZip).reduce((sum, [z, n]) => scope.has(z) ? sum + n : sum, 0)
    const coverage = Math.min(1, tracked / circle.population)
    region.radius = {supply, population:circle.population, margin:circle.margin, coverage,
      ratio:coverage >= .95 && supply ? Math.round(circle.population / supply) : undefined}
  }
  // Keep small and incomplete markets inspectable without calling them open
  // territory. Personal filters never remove competitors from either divisor.
  const radius = region.radius
  if (market.postal || !population) region.gap = 'No comparable Census area.'
  else if (!offices.length) region.gap = 'No listings here. Check coverage first.'
  else if (offices.length < 5 || stronger < 3) region.gap = 'Too few corroborated offices to compare local supply.'
  else if (population < 5000 || populationMargin == null || populationMargin > .2 * population)
    region.gap = 'The local population estimate is small or imprecise.'
  else if (!radius || radius.coverage < .95) region.gap = 'Part of the surrounding market falls outside coverage.'
  else if (radius.supply < 10 || radius.margin > .2 * radius.population) region.gap = 'The surrounding sample is too small or imprecise.'
  else {
    // A conservative sensitivity check. Use the lower of the two resident
    // ratios after subtracting sampling margins and adding one missing office.
    region.supplyFloor = Math.min((population - populationMargin) / (offices.length + 1),
      (radius.population - radius.margin) / (radius.supply + 1))
  }
  return region
}

export function createIndex(data: Pick<DirectorySnapshot, 'visible' | 'zips' | 'plans'>, nearby = false) {
  const zips = data.zips.filter(z => nearby || !z.nearby)
  const scope = new Set(zips.map(z => z.zip))
  const rows = prospects(data.visible.filter(p => scope.has(p.zip || '')), data.plans)
  const byZip = new Map<string, Prospect[]>()
  for (const row of rows) {
    if (!byZip.has(row.zip)) byZip.set(row.zip, [])
    byZip.get(row.zip)!.push(row)
  }
  const regions = markets(zips, rows.map(r => r.office)).map(m => localMarket(m, byZip.get(m.zip) || [], rows, scope))
  const ratios = regions.flatMap(r=>r.supplyFloor && r.radius?.ratio ? [r.radius.ratio] : []).sort((a,b)=>a-b)
  const middle = Math.floor(ratios.length/2)
  const typical = ratios.length>=10 ? Math.round((ratios[middle]+ratios[Math.floor((ratios.length-1)/2)])/2) : undefined
  const options = criteria(data.plans || {})
  const counts = new Map(options.map(o => [o.id, {documented:0, lead:0}]))
  for (const row of rows) for (const [id, f] of row.facts) {
    const tally = counts.get(id)
    if (tally) tally[f.kind]++
  }
  return {rows, regions, options, counts, typical, handled:new Set<string>(), byId:new Map(rows.map(r => [r.id, r])),
    byZip:new Map(regions.map(r => [r.zip, r])), byOption:new Map(options.map(o => [o.id, o]))}
}
export type Index = ReturnType<typeof createIndex>

export function areaPasses(r: Region, p: Preferences) {
  const {market, density} = r
  if (market.postal) return false
  if (p.setting === 'urban' && (density == null || density < 8000)) return false
  if (p.setting === 'suburban' && (density == null || density < 1000 || density >= 8000)) return false
  if (p.setting === 'rural' && (r.ruralPct == null || r.ruralPct < 20)) return false
  if (p.setting === 'city' && market.city !== 'Chicago') return false
  if (p.setting === 'suburbs' && market.city === 'Chicago') return false
  const median = market.incomeAbove || market.income
  if (p.minIncome && (median == null || median < p.minIncome)) return false
  if (p.maxIncome && (median == null || market.incomeAbove || median > p.maxIncome)) return false
  return true
}

export function qualifies(f: Finding | undefined, rule: Rule) {
  return !!f && (f.kind === 'documented' || rule.leads)
}
export function fitsTime(pair: RoadPair | undefined, p: Preferences) {
  return !!pair && pair[0] != null && pair[1] != null && pair[0] <= p.morning * 60 && pair[1] <= p.evening * 60
}

export function minutesSpare(pair: RoadPair | undefined, p: Preferences) {
  if (!pair || pair[0] == null || pair[1] == null) return
  return Math.floor(Math.min(p.morning*60-pair[0], p.evening*60-pair[1])/60)
}

export interface Fit {
  row: Prospect
  drive?: RoadPair
  hits: Finding[]
  exact: number
  all: boolean
  eligible: boolean
  excluded?: string
  role: boolean
  quality: number
}
export function evaluate(row: Prospect, p: Preferences, times?: Times, handled?: Set<string>): Fit {
  const hits: Finding[] = []
  const drive = p.home ? times?.get(row.id) : undefined
  let excluded = p.stronger && !row.strong ? 'Records only' : undefined
  if (p.home && !fitsTime(drive, p)) excluded = drive && drive[0] != null && drive[1] != null
    ? 'Over your drive limit' : 'No trip within 60 min or missing road'
  let total = 0
  let exact = 0
  for (const rule of p.rules) {
    const f = row.facts.get(rule.id)
    if (rule.mode === 'avoid') {
      if (qualifies(f, rule)) excluded = 'Excluded by preference'
      continue
    }
    total++
    if (f && qualifies(f, rule)) {
      hits.push(f)
      if (f.kind === 'documented') exact++
    } else if (rule.mode === 'require') excluded = 'Missing required evidence'
  }
  const role = row.facts.get('dentist_role')?.kind === 'documented'
  if (p.newOnly && p.goal==='job' && handled?.has(row.id)) excluded='Already contacted or closed out'
  // Most preferences met first, then most direct statements. A careers
  // page never compensates for a missing requirement.
  return {row, drive, excluded, eligible:!excluded, hits, role, exact, all:hits.length === total,
    quality:hits.length * (total + 1) + exact}
}

function trip(f: Fit) {
  return f.drive && f.drive[0] != null && f.drive[1] != null ? f.drive[0] + f.drive[1] : Infinity
}
const band = (f: Fit) => Math.floor(trip(f) / 600)
const byName = new Intl.Collator('en-US', {numeric:true, sensitivity:'base'})

function officeOrder(p: Preferences,adRanks?:ReadonlyMap<string,number>) {
  const job = p.goal === 'job'
  const roleValue = (f: Fit) => f.row.roleInfo?.rank ?? 0
  const career = (f: Fit) => f.row.jobs ? (f.row.work && !f.role && /hygienist/i.test(f.row.work.text) ? 1 : 2) : 0
  const history = (f: Fit) => Number(f.row.signals.has('transition') || f.row.signals.has('opened') || f.row.signals.has('moved'))
  const capacity = (f: Fit) => Number(f.row.facts.get('operatories')?.kind==='documented' || f.row.facts.get('workload')?.kind==='documented')
  return (a: Fit, b: Fit) => b.quality - a.quality ||
    (p.home && p.shorter ? band(a) - band(b) : 0) ||
    (job && adRanks ? (adRanks.get(a.row.id)??Infinity)-(adRanks.get(b.row.id)??Infinity) : 0) ||
    (job ? roleValue(b) - roleValue(a) : history(b) - history(a)) ||
    Number(!!a.row.contact) - Number(!!b.row.contact) ||
    (!job ? capacity(b)-capacity(a) : 0) ||
    (job ? career(b) - career(a) : Number(b.row.signals.has('payment')) - Number(a.row.signals.has('payment'))) ||
    Number(b.row.strong) - Number(a.row.strong) ||
    Number(b.row.names >= 2) - Number(a.row.names >= 2) ||
    Number(!!b.row.office.website) - Number(!!a.row.office.website) ||
    (p.home ? trip(a) - trip(b) : 0) ||
    Number(b.row.office.proof?.grade === 'direct') - Number(a.row.office.proof?.grade === 'direct') ||
    b.row.names - a.row.names || byName.compare(a.row.name, b.row.name) || a.row.id.localeCompare(b.row.id)
}

export interface Result extends Region {
  passed: boolean
  matches: Fit[]
  available: Fit[]
  roles: number
  roleSites: number
  careers: number
  teamPages: number
  full: number
  best: number
  bestCount: number
  leads: number
  adOffices?: number
  firstAdRank?: number
}

function areaOrder(p: Preferences) {
  const compare = (a: Result, b: Result) => b.best - a.best ||
    (p.home && p.shorter ? band(a.matches[0]) - band(b.matches[0]) : 0) ||
    (p.goal === 'scout' ? (b.supplyFloor || 0) - (a.supplyFloor || 0) :
      (b.adOffices || 0) - (a.adOffices || 0) ||
      (a.firstAdRank ?? Infinity) - (b.firstAdRank ?? Infinity) ||
      b.roleSites - a.roleSites || Number(b.roles > 0) - Number(a.roles > 0) ||
      (p.rules.some(r => r.mode !== 'avoid') ? b.bestCount - a.bestCount : 0) ||
      b.leads - a.leads || b.matches.length - a.matches.length || b.teamPages - a.teamPages) ||
    a.zip.localeCompare(b.zip)
  return compare
}

// The first three are geographically distinct when possible. Never displace
// a better preference match for spread. Keep the full sorted list available.
function varied(ranked: Result[]) {
  const picks: Result[] = []
  for (const quality of new Set(ranked.map(r => r.best))) {
    const tier = ranked.filter(r => r.best === quality)
    for (const spread of [true, false]) for (const r of tier) {
      if (picks.includes(r)) continue
      const point = center(r.zip)
      if (spread && picks.some(other => r.name === other.name ||
        (point && center(other.zip) && distanceMiles(point, center(other.zip)!) < 6))) continue
      picks.push(r)
      if (picks.length === 3) return picks
    }
  }
  return picks
}

export function recommend(index: Index, p: Preferences, times?: Times) {
  const positive = p.rules.filter(rule => rule.mode !== 'avoid')
  const order = officeOrder(p)
  const byId = new Map<string, Fit>()
  const results: Result[] = index.regions.map(r => {
    const passed = areaPasses(r, p)
    const available: Fit[] = []
    for (const row of r.offices) {
      const f = evaluate(row, p, times, index.handled)
      if (!passed) {
        f.eligible = false
        f.excluded = 'Outside area preferences'
      }
      byId.set(row.id, f)
      if (f.eligible) available.push(f)
    }
    available.sort(order)
    const matches = positive.length ? available.filter(f => f.hits.length > 0) : available
    const best = matches[0]?.quality ?? 0
    return {...r, passed, available, matches, best,
      // Several office-specific roles are stronger job evidence than
      // general careers links. Count only locations with the best fit.
      roleSites:matches.filter(f => f.quality === best && (f.row.roleInfo?.rank ?? 0) >= 2).length,
      bestCount:matches.filter(f => f.quality === best).length,
      roles:matches.filter(f => f.role).length, careers:new Set(matches.flatMap(f => f.row.jobs ? [f.row.jobs] : [])).size,
      leads:matches.filter(f => f.row.jobs || f.role).length,
      teamPages:matches.filter(f => f.row.names >= 2).length,
      full:matches.filter(f => f.all).length}
  })
  const candidates = results.filter(r => r.matches.length && r.market.population && !r.market.postal)
  const ranked = candidates.filter(r => p.goal === 'job' || !!r.supplyFloor).sort(areaOrder(p))
  const picks = varied(ranked)
  const matches = results.flatMap(r => r.matches).sort(order)
  const exact = matches.filter(f => f.exact === positive.length).length
  const full = matches.filter(f => f.all).length
  const unranked = !picks.length ? candidates.filter(r=>!!r.gap).sort((a,b)=>b.matches.length-a.matches.length).slice(0,3) : []
  return {results, ranked, picks, unranked, matches, exact, full, positive, byId, typical:index.typical,
    excludedAreas:candidates.length - ranked.length, eligible:results.reduce((n,r) => n + r.available.length, 0),
    byZip:new Map(results.map(r => [r.zip, r]))}
}
export type Search = ReturnType<typeof recommend>

// Keep the directory's eligibility, commute limits and quality tiers intact.
// A location can have several requisitions. Count it once, using the order
// chosen for Daily Job Checks. Never feed these signals into ownership mode.
export function withAds(base:Search,p:Preferences,adRanks:ReadonlyMap<string,number>):Search {
  if(p.goal!=='job' || !adRanks.size) return base
  const order=officeOrder(p,adRanks)
  const results=base.results.map(area=>{
    if(!area.matches.some(f=>adRanks.has(f.row.id))) return area
    const matches=[...area.matches].sort(order)
    const best=matches.filter(f=>f.quality===area.best && adRanks.has(f.row.id) &&
      (!p.home || !p.shorter || band(f)===band(matches[0])))
    return {...area,matches,available:[...area.available].sort(order),adOffices:best.length,
      firstAdRank:best.length?adRanks.get(best[0].row.id):undefined}
  })
  const byZip=new Map(results.map(r=>[r.zip,r]))
  const ranked=base.ranked.map(r=>byZip.get(r.zip)!).sort(areaOrder(p))
  return {...base,results,byZip,ranked,picks:varied(ranked),matches:[...base.matches].sort(order)}
}

// Preview an edit against all current constraints, with counts of distinct
// locations. These counts remain valid even for a strict zero-result search.
export function countMatches(index: Index, p: Preferences, times?: Times) {
  let any = 0, full = 0
  for (const region of index.regions) {
    if (!areaPasses(region, p)) continue
    for (const row of region.offices) {
      const f = evaluate(row, p, times, index.handled)
      if (!f.eligible) continue
      if (f.all) full++
      if (f.all || f.hits.length) any++
    }
  }
  return {any, full}
}

export function withRule(p: Preferences, id: string, patch: Partial<Rule> | null) {
  const rules = p.rules.filter(r => r.id !== id)
  if (patch) rules.push({mode:'prefer', leads:false, ...p.rules.find(r => r.id === id), ...patch, id})
  return {...p, rules}
}

// A map preview temporarily narrows the displayed offices, while the
// underlying search still supplies all the dots (including unknowns).
// Keep explicit requirements and exclusions in force during the preview.
export function previewRules(p: Preferences, id: string) {
  const existing = p.rules.find(r=>r.id===id)
  if (existing?.mode==='require') return p
  const focus:Rule = {id,mode:'require',leads:true}
  return {...p, rules:[focus,...p.rules.filter(r=>r.id!==id || r.mode==='avoid')]}
}

export function alternatives(index: Index, p: Preferences, times?: Times) {
  const choices: {label: string; next: Preferences; amount: number}[] = []
  const add = (label: string, next: Preferences) => {
    const {full, any} = countMatches(index, next, next.home ? times : undefined)
    const amount = next.rules.some(r => r.mode === 'prefer') ? any : full
    if (amount) choices.push({label, next, amount})
  }
  for (const r of p.rules) {
    const label = index.byOption.get(r.id)?.label ?? 'Unavailable plan'
    if (!r.leads && r.mode !== 'avoid' && index.counts.get(r.id)?.lead) add('Include leads for ' + label, withRule(p, r.id, {leads:true}))
  }
  if (p.home && p.evening < 60) add('Allow ' + Math.min(60, p.evening + 10) + ' min back', {...p, evening:Math.min(60, p.evening + 10)})
  if (p.home && p.morning < 60) add('Allow ' + Math.min(60, p.morning + 10) + ' min out', {...p, morning:Math.min(60, p.morning + 10)})
  if (p.setting !== 'all') add('Consider any setting', {...p, setting:'all'})
  if (p.minIncome || p.maxIncome) add('Remove income range', {...p, minIncome:0, maxIncome:0})
  if (p.stronger) add('Include records-only offices', {...p, stronger:false})
  if (p.newOnly && p.goal==='job') add('Include earlier contacts', {...p, newOnly:false})
  for (const r of p.rules) add('Remove ' + (index.byOption.get(r.id)?.label ?? 'unavailable plan'), withRule(p, r.id, null))
  if (p.home) add('Remove commute limit', {...p, home:''})
  return choices
}
