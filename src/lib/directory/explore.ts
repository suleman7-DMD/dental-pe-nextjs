import { displayName } from '@/lib/census/display-name'
import { planEvidence, RESOURCE, TOPICS, PLAN_TYPES, type Resource, type PlanIndex } from './profiles'
import { GRADE, SOURCE, geoLabel, type EvidenceSource } from './edition'
import type { LiveOffice } from './live-directory'

import { normalize, safeWebsite } from './contact'
export { normalize, safeWebsite } from './contact'

export function tokens(term: string) {
  const plain = term.replace(/\D/g, '')
  if (plain.length >= 7 && !/[a-z]/i.test(term)) return [plain.length === 11 && plain[0] === '1' ? plain.slice(1) : plain]
  return normalize(term).split(' ').filter(Boolean)
}

export function searchText(p: LiveOffice) {
  return normalize([displayName(p), p.practice_name, p.address, p.city, p.zip, p.phone,
    p.phone?.replace(/\D/g, ''), p.website,
    p.proof?.npi, p.provider_npis?.join(' '), p.location_id].filter(Boolean).join(' '))
}

export function matches(text: string, query: string[]) {
  const padded = ' ' + text + ' '
  return query.every(t => {
    if (/^[nsew]$/.test(t) || /^\d{1,2}$/.test(t)) return padded.includes(' ' + t + ' ')
    if (/^\d{3,4}$/.test(t)) return padded.includes(' ' + t)
    if (/^\d{5}$/.test(t)) return padded.includes(' ' + t + ' ')
    return text.includes(t)
  })
}

export function building(p: LiveOffice) {
  return p.zip + ' ' + normalize((p.address ?? '').split(/#|\b(?:suite|ste|unit|floor|fl|apt|room|rm)\b/i)[0])
}

export function csv(rows: unknown[][]) {
  return rows.map(line => line.map(v => {
    let text = String(v ?? '').replaceAll('"', '""')
    if (typeof v === 'string' && /^(?:\s*[+=@\-]|[\t\r\n])/.test(text)) text = "'" + text
    return '"' + text + '"'
  }).join(',')).join('\r\n')
}

export function officeCsv(offices: LiveOffice[], asOf: string, plans: PlanIndex = {}) {
  return csv([
    ['Office ID', 'Practice', 'Address', 'City', 'State', 'ZIP', 'Phone', 'Website', 'Evidence', 'Source dates',
      'Evidence links', 'Latitude', 'Longitude', 'Map precision', 'Directory date', 'Office link',
      'Practice notes with sources', 'Plan listings (confirm participation)', 'Policy conflict',
      'Dentist names on one page', 'Team page scope', 'Team page date', 'Team page', 'Patient and career links', 'Office statements about specific products'],
    ...offices.map(p => {
      const dates = Object.entries(p.proof?.sources ?? {}).map(([source, date]) => SOURCE[source as EvidenceSource] + ' ' + date)
      const roster = p.profile?.roster
      const notes = p.profile?.notes?.map(n => [
        TOPICS[n.kind], n.scope === 'practice' ? 'Practice-wide' : 'Office', n.method ? 'Website summary' : 'Individual review',
        n.text, n.date, safeWebsite(n.link),
      ].join(' • '))
      const listings = planEvidence(p.profile,plans).map(n =>
        [n.label,PLAN_TYPES[n.kind],n.date,safeWebsite(n.link)].join(' • '))
      const resources = Object.entries(p.profile?.resources?.links ?? {}).map(([k,v]) =>
        [RESOURCE[k as Resource],p.profile?.resources?.date,safeWebsite(v)].join(' • '))
      return [p.location_id, displayName(p), p.address, p.city, p.state, p.zip, p.phone, safeWebsite(p.website),
        p.proof && GRADE[p.proof.grade].label, dates.join(' | '), p.proof?.links?.map(safeWebsite).filter(Boolean).join(' | '),
        p.latitude, p.longitude, geoLabel(p), asOf,
        (typeof window === 'undefined' ? '' : window.location.origin) + '/directory?office=' + encodeURIComponent(p.location_id || ''),
        notes?.join('\n'), listings.join('\n'), p.profile?.paymentConflict ? 'Conflicting plan entries hidden. Call office.' : '',
        roster?.count, roster?.scope, roster?.date, safeWebsite(roster?.link), resources.join('\n'),
        p.profile?.planStatements?.map(f => [f.product, f.status, f.text, f.date, safeWebsite(f.link)].join(' • ')).join('\n')]
    }),
  ])
}

export function downloadCsv(data: string, name: string) {
  downloadText('\uFEFF' + data, name + '.csv', 'text/csv')
}

export function downloadText(data: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
