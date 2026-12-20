// Normalize typed street variants without combining two suite or house numbers.
const streetTerms: Record<string, string> = {
  north: 'n', east: 'e', west: 'w', south: 's', street: 'st', avenue: 'ave',
  lane: 'ln', boulevard: 'blvd', place: 'pl', road: 'rd', drive: 'dr', highway: 'hwy', suite: 'ste',
}
export function normalize(text: string) {
  return text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/)
    .map(t => Object.hasOwn(streetTerms, t) ? streetTerms[t] : t).join(' ')
}

// Never turn credentials, local endpoints or arbitrary query strings into links.
export function safeWebsite(value?: string | null) {
  if (typeof value !== 'string' || !value.trim() || value.length > 512 || /[\s\\<>"\x60]/.test(value.trim())) return null
  try {
    const s = value.trim()
    const u = new URL(/^[a-z][a-z+\d.-]*:/i.test(s) ? s : 'https://' + s)
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.port ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,18}$/.test(u.hostname) ||
      /\.(internal|test|local|onion|example|invalid|localhost)$/.test(u.hostname)) return null
    // Public job references allow exactly one listing ID. Never pass tracking or applicant parameters.
    if (u.hostname === 'www.indeed.com' && u.pathname === '/viewjob') {
      return /^https:\/\/www\.indeed\.com\/viewjob\?jk=[a-f0-9]{16}$/.test(s) ? s : null
    }
    if (u.search && u.search !== '?lang=en-US' &&
      !/^https:\/\/data\.cityofchicago\.org\/resource\/ydr8-5enu\.json\?permit_=B?\d{9}&\$select=permit_,issue_date,street_number,street_direction,street_name,work_description$/.test(s) &&
      !(u.hostname === 'public.iema.state.il.us' && /^\?facilityId=\d{7}$/.test(u.search))) return null
    if (u.hash && !/^#(?:page=\d+|[a-z0-9_-]{1,72})$/i.test(u.hash)) return null
    return u.href
  } catch { return null }
}

export function contactPhone(value?: string | null) {
  if (typeof value !== 'string' || !/^[\d \-+.()]+$/.test(value)) return ''
  const digits = value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) && new Set(digits).size > 2 ? digits : ''
}

// For auto-applying a change, #102, "suite 102" and a separate suite field
// must agree. A plain street address is deliberately insufficient for a suite.
export function exactSite(address?: string | null, suite?: string | null) {
  if (typeof address !== 'string' || !address.trim() || (suite && typeof suite !== 'string')) return null
  const [street, unit, extra] = address.split(/\s*(?:#|\b(?:ste|suite|unit)\b\.?\s*#?)\s*/i)
  const explicit = suite && normalize(suite.replace(/^(?:ste|suite|unit)\b\.?\s*/i, ''))
  if (extra != null || (unit != null && !normalize(unit)) ||
    (explicit && unit && normalize(unit) !== explicit)) return null
  return normalize(street) + '|' + (explicit || normalize(unit ?? ''))
}
