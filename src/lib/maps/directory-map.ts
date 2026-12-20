import { mapIssue, researchState, type LiveOffice } from '@/lib/directory/live-directory'

import { GRADE, GRADES, type Grade, estimated } from '@/lib/directory/edition'
export const MAP_STATES = GRADES
export type MapState = Grade | 'confirmed' | 'unresolved' | 'unchecked'
// The archive retains its original status vocabulary. A roster of current
// offices groups points by evidence, independently of map precision.
// Colors avoid the population (teal→purple→magenta→yellow), income (orange)
// and education (purple) ramps so dots stay distinct on every map layer.
export const MAP_META = {
  direct: { ...GRADE.direct, short: 'Website', color: '#007D70' },
  reviewed: { ...GRADE.reviewed, short: 'Reviewed', color: '#375DAE' },
  supported: { ...GRADE.supported, short: 'Records', color: '#CE640C' },
  confirmed: { label: 'Checked · confirmed', short: 'Confirmed', color: '#12A150', description: 'Checked and confirmed as a current GP office, including offices whose details were corrected (resolved).' },
  unresolved: { label: 'Checked · unresolved', short: 'Unresolved', color: '#F2A10C', description: 'Checked by the validator, but it could not confirm the office yet. It stays in the directory.' },
  unchecked: { label: 'Not yet checked', short: 'Unchecked', color: '#64748B', description: 'No office-validator result yet.' },
} as const
export function mapState(p: Pick<LiveOffice, 'web_check' | 'proof'>): MapState {
  if (p.proof) return p.proof.grade
  const state = researchState(p)
  return state === 'updated' ? 'confirmed' : state
}
export function mapRoster(rows: LiveOffice[], selected: MapState | 'all' | readonly MapState[] = 'all') {
  const current = rows.filter(p => p.web_check?.effect !== 'removed')
  const counts: Partial<Record<MapState, number>> = current.some(p => p.proof)
    ? { direct: 0, reviewed: 0, supported: 0 } : { confirmed: 0, unresolved: 0, unchecked: 0 }
  for (const p of current) {
    const state = mapState(p)
    counts[state] = (counts[state] ?? 0) + 1
  }
  const keep = (s: MapState) => selected === 'all' || (typeof selected === 'string' ? s === selected : selected.includes(s))
  const listed = current.filter(p => keep(mapState(p)))
  const mapped = listed.filter(p => !mapIssue(p))
  return { counts, listed, mapped,
    missing: listed.filter(p => mapIssue(p) === 'missing_coordinates').length,
    moved: listed.filter(p => mapIssue(p) === 'address_changed').length,
    geocoded: mapped.filter(estimated).length,
  }
}
/**
 * Location ids whose map status changed between two live snapshots. Offices that
 * merely enter or leave the selection (search, area) are not status changes.
 */
export function changedStatuses(previous: ReadonlyMap<string, MapState>, next: ReadonlyMap<string, MapState>): string[] {
  const changed: string[] = []
  for (const [id, state] of next) { const before = previous.get(id); if (before && before !== state) changed.push(id) }
  return changed
}
