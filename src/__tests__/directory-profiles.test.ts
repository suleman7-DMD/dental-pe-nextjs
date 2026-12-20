import { describe, expect, it } from 'vitest'
import { activeProfile,currentPlans,planEvidence, type Profile, type ProfileNote, type PlanIndex } from '@/lib/directory/profiles'
import { accepts,facets,filterParams,highlights,officeIndex,officeSearch,parseSelection,toggleChoice } from '@/lib/directory/filters'
import { safeWebsite } from '@/lib/directory/contact'
import { officeCsv } from '@/lib/directory/explore'
import type { LiveOffice } from '@/lib/directory/live-directory'
import { byMarket,marketCsv,markets } from '@/lib/directory/markets'
import { zipColor } from '@/lib/maps/zip-layer'
import { clusterRadius,selectionTitle,sharedCoordinates,toFeatures, type MapOffice } from '@/lib/maps/office-layers'

const date='2026-12-10'
const today='2026-12-20'
const site='https://dentist.org/'
const link=site+'team'
const note:ProfileNote={kind:'payment',date,link,text:'Practice excludes Medicaid.',scope:'practice',tags:['no_medicaid']}
const plans:PlanIndex = {
  one:{kind:'network',product:'dental',label:'Network',link:'https://plans.org/network',date},
  two:{kind:'medicaid',product:'med',label:'Medicaid dental',link:'https://plans.org/m.pdf',date},
  three:{kind:'children',product:'kid',label:'Family',link:'https://insurekidsnow.gov/',date},
  four:{kind:'exchange',product:'exchange',label:'Other dental',link:'https://plans.org/exchange',date},
}
const raw:Profile={
  dentists:['1234567890'], listings:[{ref:'one'},{ref:'two',page:7},{ref:'three',checked:date},{ref:'four'}],
  resources:{date,links:{jobs:site+'careers',team:link}},
  roster:{count:4,date,scope:'practice',link},
  notes:[note,{...note,kind:'hours',tags:['saturday'],method:'website',scope:'office',text:'Saturday visits.'}],
}
const office = {
  practice_name:'Lake Dental',location_id:'lake',phone:'3125551234',city:'Chicago',zip:'60602',state:'IL',
  address:'100 Main St',website:site,proof:{grade:'direct',rule:'manual',sources:{site:date}},
  profile:activeProfile(raw,plans,today,site),
} as LiveOffice

describe('time-limited public profiles',() => {
  it('keeps contact cautions specific to the reviewed location and includes them in the CSV',() => {
    const warning:ProfileNote = {...note,kind:'contact',tags:['confirm_suite'],scope:'office',text:'Call about Suite B.'}
    const read = (n:ProfileNote) => activeProfile({notes:[n]},plans,today,site)
    expect(read({...warning,scope:'practice'})).toBeUndefined()
    expect(read({...warning,method:'website'})).toBeUndefined()
    expect(read({...warning,date:'2024-12-20'})).toBeUndefined()
    const row = {...office,profile:read(warning)}
    expect(officeCsv([row],today,plans)).toContain('Confirm before visiting')
    expect(officeCsv([row],today,plans)).toContain(warning.text)
  })

  it('hides contradictory payer claims from display, filtering and exports',() => {
    expect(office.profile?.paymentConflict).toBe(true)
    expect(office.profile?.listings?.map(n=>n.ref)).toEqual(['one','four'])
    const index=officeIndex(office,plans)
    expect(index.signals.has('medicaid_mentioned')).toBe(false)
    expect(index.signals.has('plan_med')).toBe(false)
    expect(index.signals.get('no_medicaid')).toBe('practice')
    const csv=officeCsv([office],date,plans)
    expect(csv).toContain('Practice excludes Medicaid.')
    expect(csv).toContain('Practice-wide')
    expect(csv).toContain('Conflicting plan')
    expect(csv).not.toContain('plans.org/m.pdf')
    expect(csv).not.toContain('Prior ownership')
    const child = activeProfile({...raw,notes:[{...note,tags:['kids_medicaid','no_adult_medicaid']}]},plans,today,site)
    expect(child?.listings?.map(n => n.ref)).toEqual(['one','three','four'])
    const without=activeProfile({...raw,notes:[{...note,tags:['out_of_network']}]},plans,today,site)
    expect(without?.listings).toBeUndefined()
    expect(without?.paymentConflict).toBe(true)
  })
  it('does not mistake FFS for out of network or group team sizes for solo or local staffing',()=>{
    const profile=activeProfile({...raw,notes:[{...note,tags:['fee_for_service','network']}]},plans,today,site)
    expect(planEvidence(profile,plans).map(p=>p.link)).toContain('https://plans.org/m.pdf#page=7')
    const idx=officeIndex({...office,profile},plans)
    expect(idx.signals.has('roster2')).toBe(false)
    expect(idx.signals.has('out_of_network')).toBe(false)
    expect(idx.signals.has('jobs')).toBe(true)
    expect(idx.signals.has('recruitment')).toBe(false)
    for (const count of [1,2,4]) {
      const row=officeIndex({...office,profile:{...profile,roster:{count,date,scope:'office',link}}},plans)
      expect(row.signals.has('roster4')).toBe(count>=4)
      expect(row.signals.has('roster2')).toBe(count>=2)
      expect(row.signals.has('solo')).toBe(false)
    }
  })
  it('expires sources at the next plan year and independently by observation date',()=>{
    expect(Object.keys(currentPlans(plans,'2027-01-02'))).toEqual(['one','three'])
    expect(Object.keys(currentPlans(plans,'2027-02-01'))).toEqual([])
    expect(Object.keys(currentPlans(plans,'2026-12-09'))).toEqual([])
    const checked=activeProfile(raw,{},'2027-02-01',site)
    expect(checked?.notes).toHaveLength(1)
    expect(checked?.roster).toBeUndefined()
    expect(checked?.resources).toBeUndefined()
    expect(checked?.dentists).toBeUndefined()
    expect(activeProfile(raw,{},'2027-06-01',site)).toBeUndefined()
    expect(activeProfile(raw,{},'2026-11-01',site)).toBeUndefined()
  })
  it('withholds injected fields, invalid URLs and foreign-site summaries',()=>{
    const fake={...raw,resources:{date,links:{jobs:'javascript:hello'}},notes:[{...note,link:'file:///etc/passwd'},raw.notes![1]],freeform:'draft'}
    expect(activeProfile(fake,{},today,'https://alt.org/')).toBeUndefined()
    const permit='https://data.cityofchicago.org/resource/ydr8-5enu.json?permit_=101234567&$select=permit_,issue_date,street_number,street_direction,street_name,work_description'
    expect(safeWebsite(permit)).toBe(permit)
    expect(safeWebsite(permit+'&secret=secret')).toBeNull()
    expect(safeWebsite(permit.replace('org/','org.evil.com/'))).toBeNull()
    expect(safeWebsite(permit.replace('https://','http://'))).toBeNull()
    expect(activeProfile({listings:[{ref:'one'},{ref:'one'},{ref:'two'},{ref:'three'}]},plans,today)?.listings).toEqual([{ref:'one'}])
  })
})

describe('evidence facets',()=>{
  it('accepts any choice in a category and all categories, with reproducible URLs',()=>{
    const groups=facets(plans)
    const params=new URLSearchParams('fees=solo,no_medicaid,ppo&care=saturday&grade=fake&plan=plan_dental')
    const selected=parseSelection(groups,params)
    expect(selected).toEqual({fees:['ppo','no_medicaid'],care:['saturday'],plan:['plan_dental']})
    const index=officeIndex(office,plans)
    expect(accepts(index,Object.values(selected))).toBe(true)
    const changed=toggleChoice(selected,'fees','no_medicaid')
    expect(accepts(index,Object.values(changed))).toBe(false)
    expect(filterParams(groups,changed).fees).toBe('ppo')
    expect(officeSearch('Chicago 60602')(index)).toBe(true)
    expect(officeSearch('312-555-1234')(index)).toBe(true)
    expect(officeSearch('60044')(index)).toBe(false)
    expect(highlights(index)).toContain('No Medicaid (practice)')
  })
})

describe('market context',()=>{
  const zips=['60602','60022','60017'].map((zip,i) => ({zip,city:'City',postal:i===2?'po_box' as const:null}))
  const m=markets(zips,[office,office])
  it('uses the full listed-office denominator and preserves uncertainty, unknowns and open-ended values',()=>{
    expect(m[0].residents).toBe(Math.round(m[0].population!/2))
    expect(m[0].residentMargin).toBe(Math.ceil(m[0].populationMargin!/2))
    expect(m[1].income).toBeUndefined()
    expect(m[1].incomeAbove).toBe(250000)
    expect(m[1].residents).toBeUndefined()
    expect(m[2].residents).toBeUndefined()
    expect([...m].sort(byMarket('income',true))[0].zip).toBe('60022')
    expect([...m].sort(byMarket('residents',false))[0].zip).toBe('60602')
    expect(zipColor(m[0])).not.toBe(zipColor(m[1]))
    expect(marketCsv(m,today)).toContain('2020–2024 ACS')
  })
  it('groups only coincident pins without moving suites',()=>{
    const a={id:'a',lon:-87.639,lat:41.88,status:'direct'} as MapOffice
    const rows=[a,{...a,id:'b'},{...a,id:'c',lon:a.lon+0.0001}]
    expect(selectionTitle(rows.slice(0,2))).toBe('2 offices at this pin')
    expect(selectionTitle(rows)).toBe('3 offices nearby')
    expect(sharedCoordinates(rows)[0].map(o=>o.id)).toEqual(['a','b'])
    expect(toFeatures(rows).features.map(f=>f.properties?.shared)).toEqual([true,true,false])
    expect(toFeatures(rows).features[0].geometry).toEqual({type:'Point',coordinates:[a.lon,a.lat]})
    expect(clusterRadius(3)).toBeLessThan(clusterRadius(250))
  })
})
