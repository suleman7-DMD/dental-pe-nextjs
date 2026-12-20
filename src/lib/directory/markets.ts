import type { DirectorySnapshot, LiveOffice } from './live-directory'
import type { PostalClass } from './edition'
import { csv } from './explore'
import raw from './zip-areas.json'

export interface Area {
  population?:number
  populationMargin?:number
  income?:number
  incomeMargin?:number
  incomeAbove?:number
  dentalEstablishments?:number
  bounds?:number[]
  center?:number[]
}

export const areas:Record<string,Area> = raw
export interface Market extends Area {
  zip:string
  city:string
  postal?:PostalClass | null
  nearby?:boolean
  offices:number
  direct:number
  reviews:number
  withNotes:number
  residents?:number
  residentMargin?:number
}

// This is a ratio for the full published directory. Filtered, saved and
// in-viewport subsets must never become a denominator for market comparisons.
export function markets(zips:DirectorySnapshot['zips'], all:LiveOffice[]) {
  const byZip = new Map<string, LiveOffice[]>()
  for (const office of all) {
    if (!office.zip) continue
    if (!byZip.has(office.zip)) byZip.set(office.zip,[])
    byZip.get(office.zip)!.push(office)
  }
  return zips.map(({zip,city,postal,nearby,leads}):Market => {
    const rows = byZip.get(zip) ?? []
    const area = areas[zip] ?? {}
    const divisor = !postal && area.population && rows.length ? rows.length : undefined
    return {zip, city, postal, nearby, offices:rows.length, reviews:leads ?? 0,
      direct:rows.filter(p => p.proof?.grade === 'direct').length,
      withNotes:rows.filter(p => p.profile?.notes?.length).length, ...area,
      residents:divisor ? Math.round(area.population! / divisor) : undefined,
      residentMargin:divisor && area.populationMargin != null ? Math.ceil(area.populationMargin / divisor) : undefined}
  })
}

export const metric = {
  zip:'ZIP', city:'Area', offices:'Offices', population:'Residents', residents:'Residents / office',
  income:'Median household income', dentalEstablishments:'All dental employers',
}
export type Column = keyof typeof metric

export function byMarket(column:Column,descending:boolean) {
  const value = (row:Market) => column === 'income' ? row.incomeAbove ?? row.income : row[column]
  return (a:Market,b:Market) => {
    const x=value(a), y=value(b)
    if (x == null && y != null) return 1
    if (x != null && y == null) return -1
    const diff = typeof x === 'number' && typeof y === 'number' ? x-y : String(x).localeCompare(String(y))
    return (descending ? -diff : diff) || a.zip.localeCompare(b.zip)
  }
}

export const number = (n?:number) => n == null ? '—' : n.toLocaleString('en-US')
export const dollars = (n?:number) => n == null ? '—' : '$'+number(n)
export const income = (m:Area) => m.incomeAbove ? dollars(m.incomeAbove)+'+' : dollars(m.income)

export function marketCsv(markets:Market[], date:string) {
  return csv([
    ['ZIP','Area','USPS type','Nearby','Directory date','Listed general offices','Office website matches',
      'With notes','Residents per listed office','Resident ratio MOE from population only',
      '2020–2024 ACS population (ZCTA)','90% MOE population','2020–2024 ACS median household income (2024 USD)',
      '90% MOE income','Income above (open ended)','2023 dental establishments with payroll including specialists'],
    ...markets.map(m => [m.zip,m.city,m.postal || 'standard',m.nearby ? 'yes':'no',date,m.offices,m.direct,m.withNotes,
      m.residents,m.residentMargin,m.population,m.populationMargin,m.income,m.incomeMargin,m.incomeAbove,m.dentalEstablishments]),
  ])
}
