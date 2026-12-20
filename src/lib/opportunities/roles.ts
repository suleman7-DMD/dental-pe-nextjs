import type {ProfileNote} from '../directory/profiles'

export const roleFilters = [
  ['associate_role', 'Associate', 'A dentist role explicitly described as an associate position. This says nothing about existing staff.'],
  ['full_time_role', 'Full-time', 'The dentist role itself mentions full-time work. Confirm the hours.'],
  ['part_time_role', 'Part-time', 'The dentist role itself mentions part-time work. Confirm the days.'],
  ['lead_role', 'Lead dentist', 'A description of a lead dentist role. Check the responsibilities and experience requested.'],
] as const

// The earliest releases used careers/recruitment for multiple professions.
// A general description of the clinical team is insufficient.
export function dentistRole(n: ProfileNote) {
  if (n.kind !== 'work') return false
  if (n.tags.includes('dentist_role')) return true
  return n.tags.some(tag => tag === 'recruitment' || tag === 'careers') &&
    /\b(?:associate|general) dentist (?:role|opportunit(?:y|ies)|position|requirements?)\b/i.test(n.text) &&
    !/\b(?:no|without|not seeking|does not (?:list|mention|advertise)) (?:an? )?(?:associate|general) dentist/i.test(n.text)
}

// Summarize a SINGLE office-scoped source. Do not combine working hours,
// titles or experience across unrelated listings, rosters or group sites.
export function describeRole(n:ProfileNote) {
  if (!dentistRole(n) || n.scope !== 'office') return
  const text = n.text
  const title = text.split(/[.!?]\s/).find(s =>
    /\b(?:lead dentist|associate(?: dentist)?|general dentist|dentist) (?:role|position|opening|opportunity|job)\b/i.test(s) &&
    !/\b(?:no|without|not|hygienist|assistant|front desk)\b/i.test(s))
  const lead = /\blead dentist (?:role|position|opening|opportunity|job)\b/i.test(title || '')
  const associate = /\bassociate(?: dentist)? (?:role|position|opening|opportunity|job)\b/i.test(title || '')
  const full = /\bfull[ -]time\b/i.test(title || '')
  const part = /\bpart[ -]time\b/i.test(title || '')
  const schedule = full === part ? '' : full ? 'Full-time' : 'Part-time'
  const kind = lead === associate ? 'dentist' : lead ? 'lead dentist' : 'associate'
  const mismatch = /different (?:unit|address)|confirm the work location/i.test(text)
  const file = /keep(?:s|ing)? applications on file/i.test(text)
  const requirements = !title && /dentist requirements/i.test(text)
  const experience = title && !/\b(?:hygienist|assistant|front desk|does not|doesn't)\b/i.test(text) ?
    /\b(?:asks for|requires|requests) (\d{1,2}\+? years?) of experience\b/i.exec(text)?.[1] : undefined
  const rank = file || mismatch || requirements ? 1 : schedule ? 3 : 2
  const headline = file ? 'Keeps dentist applications on file' : mismatch ? 'Dentist role · Confirm work address' :
    requirements ? 'Dentist application requirements' : !title ? 'Dentist role mentioned' :
      (schedule ? schedule + ' ' + kind : kind[0].toUpperCase() + kind.slice(1)) + ' role' +
        (experience ? ' · ' + experience + ' requested' : '')
  return {source:n,rank,kind,schedule,experience,headline,mismatch,file,requirements}
}

export type Role = NonNullable<ReturnType<typeof describeRole>>
export function primaryRole(notes:ProfileNote[]):Role|undefined {
  return notes.map(describeRole).filter((t):t is Role=>!!t)
    .sort((a,b)=>b.rank-a.rank || b.source.date.localeCompare(a.source.date))[0]
}
