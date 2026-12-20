import type { ReviewLead } from './edition'
import { contactPhone, safeWebsite } from './contact'

export type Decision = {
  id: string
  basis: string
  date: string
  note: string
  links: string[]
} & ({
  action: 'include'
  name: string; address: string; city: string; zip: string; phone: string; website: string | null
} | { action: 'hold' })

const validText = (s:string) => !!s && s.length <= 200 && !/\p{C}/u.test(s)

export function decision(row: ReviewLead, revision: string, values: FormData, today: Date): Decision {
  const field = (name: string) => String(values.get(name) ?? '').trim()
  const action = field('action')
  const note = field('note').replace(/\s+/g, ' ')
  const links = Array.from(new Set(field('links').split(/\s+/g).filter(Boolean)))
  const website = field('website') || null
  if (action === 'include' && website && !links.includes(website)) links.unshift(website)
  if (links.length < 1 || links.length > 10 || links.some(s => !s.startsWith('https://') || !safeWebsite(s))) {
    throw new Error('Use public HTTPS links without sign-in details or tracking. Add at least one source.')
  }
  if (note.length < 8 || note.length > 650) throw new Error('Write a brief public explanation in 8 to 650 characters.')
  const common = {id:row.id, basis:revision, date:today.toISOString().slice(0,10), note, links}
  // Never export a suspected residence or telephone number with a hold.
  if (action === 'hold') return {...common, action}
  if (action !== 'include' || !values.has('confirmed')) throw new Error('Confirm that the sources support an active general dental office.')
  const name = field('name'), address = field('address'), city = field('city'), zip = field('zip')
  const phone = contactPhone(field('phone'))
  if (![name,address,city].every(validText) || !/^\d/.test(address) || !/^6\d{4}$/.test(zip) || !phone) {
    throw new Error('Check the practice name, numbered street, city, ZIP and 10-digit business phone.')
  }
  return {...common, action, name, address, city, zip, phone, website}
}

export function decisionsFile(items: Decision[]) {
  return items.map(x => JSON.stringify(x)).join('\n') + '\n'
}
