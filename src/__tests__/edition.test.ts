import { describe, expect, it } from 'vitest'
import {
  type OfficeData, type Edition, projectEdition, watchedSnapshot, validateEdition,
  officeLink, directions, geoLabel, lastEvidence,
} from '@/lib/directory/edition'
import { type DirectoryWebCheck } from '@/lib/supabase/queries/directory-web-checks'
import { exactSite } from '@/lib/directory/contact'
import { building, safeWebsite, csv, tokens, matches, searchText, officeCsv } from '@/lib/directory/explore'
import { decision, decisionsFile } from '@/lib/directory/review'

const asOf = '2026-12-01'
const later = '2026-12-12T20:00:00Z'
const a: OfficeData = {
  id:'new001', legacy:'old001', priorCheck:'2026-09-26', name:"O’Brien Smiles", zip:'60602',
  address:'30 N Michigan Ave, Ste 200', city:'Chicago', grade:'direct', sources:{site:asOf}, rule:'prior_web',
  phone:'(312) 555-2030', website:'https://smiles.org/', network:'test_group', tier:'unverified',
  clinicians:['1234567890'], npi:'1234567890', established:1999, geo:{source:'cook_county',lat:41.88,lon:-87.62},
}
const b: OfficeData = {...a, id:'new002', legacy:'old002', name:'Sunrise Dental',
  address:'30 North Michigan Avenue #300', phone:'(312) 555-2002'}
const c: OfficeData = {...a, id:'new003', legacy:'old003', zip:'60169', city:'Hoffman Estates', address:'70 Golf Rd', geo:null}
const edition: Edition = {
  schema:1, asOf, offices:[a,b,c], zips:[
    {zip:a.zip,city:a.city,facilities:2,leads:1,nearby:false},
    {zip:c.zip,city:c.city,facilities:1,leads:0,nearby:true},
  ], previousRemoved:5, checks:{count:5,last:'2026-09-29T13:00:00Z'},
  summary:{total:3,mapped:2,watched:1,nearby:1,represented:2},
  market:{total:2,mapped:2,watched:1,represented:1},
  sources:{iema:3}, review:[{id:'held',source:'legacy',zip:a.zip,reason:'phone_alias',match:c.id}],
}
const change: DirectoryWebCheck = {
  location_id:a.legacy!, zip:a.zip, checked_at:'2026-12-10', recorded_at:'2026-12-11T15:00:00Z', effect:'open_corrected',
  as_seen:{name:"O'Brien Smiles LLC", address:'30 North Michigan Avenue', suite:'200', phone:'13125552030'},
  decision:'keep', reason:null, duplicate_of:null, gp_scope:'gp', observed:{phone:'(312) 555-2031'},
  evidence:[{kind:'first_party_site',url:'https://smiles.org/',quote:'private excerpt'}],
  signals:[],ties_by:[],note:'private note',
}
const removal: DirectoryWebCheck = {...change, effect:'removed', reason:'closed', observed:{}}
function project(...checks:DirectoryWebCheck[]) { return projectEdition(edition,'abc',later, checks) }

describe('office editions', () => {
  it('keeps separate tenants and nearby towns with an explicit scope', () => {
    validateEdition(edition)
    const result = project()
    expect(result.visible.map(p => p.location_id)).toEqual([a.id,b.id,c.id])
    expect(building(result.visible[0])).toBe(building(result.visible[1]))
    expect(watchedSnapshot(result).visible.map(p => p.location_id)).toEqual([a.id,b.id])
    expect(watchedSnapshot(result).review![0].match).toBeUndefined()
    expect(result.review![0].match).toBe(c.id)
    expect(officeLink(result.visible[0])).toBe('/directory?office=new001')
    expect(decodeURIComponent(directions(result.visible[0]))).toContain('Ste 200, Chicago, IL 60602')
    expect(geoLabel(result.visible[2])).toContain('No reliable')
    expect(lastEvidence(result.visible[0])).toBe(asOf)
  })
  it('publishes only contact and evidence fields even if old dossiers reappear in a supplied record', () => {
    const stale = {...a, note:'private note', legacyDetail:true, inherited:'private detail'}
    const review = {...edition.review[0],name:'private name',address:'private address'}
    const output = projectEdition({...edition,offices:[stale,b,c],review:[review]},'a',later,[])
    const body=JSON.stringify(output)
    expect(body).not.toContain('private')
    expect(body).not.toContain('test_group')
    expect(body).not.toContain('unverified')
    expect(body).not.toContain('1999')
    expect(body).not.toContain('old001')
    expect(output.visible[0].network_id).toBeNull()
    const profile={notes:[{kind:'hours' as const,tags:['saturday'],text:'Old office hours.',scope:'office' as const,date:asOf,link:a.website!}]}
    const row={...a,profile}
    const updated=projectEdition({...edition,offices:[row,b,c]},'a',later,[change])
    expect(updated.visible[0].profile).toBeUndefined()
    expect(project(removal).removed[0].address).toBeNull()
    expect(project(removal).removed[0].phone).toBeNull()
  })
  it('rejects duplicate IDs, missing entries, bad geography, unsafe links and unreconciled totals', () => {
    for (const invalid of [{schema:2}, {offices:[a,a,c]}, {offices:[a,b]},
      {market:{...edition.market,mapped:0}}, {review:[]}, {checks:{count:5,last:'bad'}},
      {offices:[{...a, geo:{source:'national_address',lat:44,lon:-71}},b,c]},
      {offices:[{...a, links:['javascript:foo']},b,c]},
      {offices:[{...a, phone:'123'},b,c]}]) {
      expect(() => validateEdition({...edition,...invalid} as Edition)).toThrow()
    }
  })
  it('never lets a replay, missing timestamp or future date wipe a new office', () => {
    for (const item of [{checked_at:'2026-09-25'}, {recorded_at:'2026-09-28'}, {recorded_at:undefined},
      {checked_at:'2026-12-15'}, {checked_at:'invalid'}]) {
      expect(project({...removal,...item})).toEqual(project())
    }
    const manual = {...a,rule:'manual',sources:{review:removal.checked_at}}
    expect(projectEdition({...edition,offices:[manual,b,c]},'id',later,[removal]).visible).toHaveLength(3)
  })
  it('only removes the exact office with affirmative evidence', () => {
    const {visible,removed} = project(removal)
    expect(visible.map(p => p.location_id)).toEqual([b.id,c.id])
    expect(removed.map(p => p.location_id)).toEqual([a.id])
    for (const mismatch of [{suite:null},{suite:'300'},{phone:b.phone},{name:b.name},{address:'32 N Michigan Ave'}]) {
      const result = project({...removal, as_seen:{...removal.as_seen,...mismatch}})
      expect(result.visible).toHaveLength(3)
      expect(result.removed).toEqual([])
      expect(result.zips[0].leads).toBe(2)
    }
    expect(project({...removal,evidence:[]}).visible).toHaveLength(3)
    expect(exactSite(a.address,'400')).toBeNull()
    expect(exactSite(a.address,'200')).toBe(exactSite('30 North Michigan Avenue #200'))
  })
  it('disregards stale checks in an unordered batch and strips sensitive notes and inherited attribution', () => {
    const result = project(change,{...removal,checked_at:'2026-12-06'})
    const office = result.visible[0]
    expect(office.phone).toBe(change.observed.phone)
    expect(office.network_id).toBeNull()
    expect(office.year_established).toBeNull()
    expect(office.npi).toBe('')
    expect(office.provider_npis).toEqual([])
    expect(office.proof?.grade).toBe('reviewed')
    expect(office.proof?.links).toEqual(['https://smiles.org/'])
    expect(JSON.stringify(result)).not.toContain('private')
    expect(edition.offices[0]).toEqual(a)
    expect(project({...change,observed:{name:'Other Dental'}}).visible[0].website).toBeNull()
  })
  it('holds moves, suite changes, bad numbers, divergent websites and contact collisions for rematching', () => {
    for (const observed of [{suite:'300'},{address:'40 N Michigan Ave'},{zip:'60010'},{phone:b.phone},{phone:'123'},
      {website:'javascript:alert(1)'},{website:'https://other.org/'}]) {
      const result = project({...change,observed})
      expect(result.visible.map(p => p.location_id)).toEqual([b.id,c.id])
      expect(result.review!.at(-1)?.reason).toBe('new_check')
    }
  })
  it('does not infer closure from weak evidence or admit an unrelated new lead', () => {
    const result = project({...change,effect:'no_web_evidence'},
      {...change,location_id:'unknown',observed:{name:'Sensitive name'}})
    expect(result.visible).toHaveLength(3)
    expect(result.review).toHaveLength(3)
    expect(JSON.stringify(result)).not.toContain('Sensitive name')
    expect(result.visible[0].phone).toBe(a.phone)
    expect(project({...change,gp_scope:'specialist_only'}).visible[0].phone).toBe(a.phone)
  })
})

describe('lookup and downloads', () => {
  const row = project().visible[0]
  it('matches full ZIPs, address tokens, suite, accent variants, phone, and NPI', () => {
    const text = searchText(row)
    for (const query of ["Obrien",'O’Brien','30 North Michigan','Suite 200','60602','Chicágo','3125552030','+1 (312) 555-2030','1234567890']) {
      expect(matches(text,tokens(query)),query).toBe(true)
    }
    for (const query of ['3 N Michigan','30 S Michigan', '60603','1506']) expect(matches(text,tokens(query))).toBe(false)
  })
  it('never creates an active spreadsheet formula or leaks a note', () => {
    expect(csv([['a,"b"', ' =SUM(1)', '+1333', '@feed',-87.3]])).toBe('"a,""b""","\' =SUM(1)","\'+1333","\'@feed","-87.3"')
    expect(officeCsv([{...row, proof:{...row.proof!,note:'private'}}],asOf)).not.toContain('private')
  })
  it('restricts contact and evidence links', () => {
    expect(safeWebsite('www.smiles.org')).toBe('https://www.smiles.org/')
    for (const s of ['javascript:alert(1)','mailto:a@b.co','https://internal.local','https://smiles.org?token=aaa',
      'http://localhost:8080','https://user:password@a.co','https://127.0.0.1']) expect(safeWebsite(s)).toBeNull()
  })
  it('requires affirmative contact confirmation, a public reason and dated sources for decisions', () => {
    const form = new FormData()
    const lead = edition.review[0]
    const date = new Date(later)
    for (const [k,v] of Object.entries({action:'include',name:a.name,phone:a.phone,address:a.address,city:a.city,
      zip:a.zip,website:a.website!,note:'Confirmed current office and general care.',links:'https://evidence.org/'})) form.set(k,v)
    expect(() => decision(lead,'sha',form,date)).toThrow(/Confirm/)
    form.set('confirmed','on')
    const saved = decision(lead,'sha',form,date)
    expect(saved).toMatchObject({basis:'sha',date:'2026-12-12',phone:'3125552030',links:[a.website,'https://evidence.org/']})
    form.set('action','hold')
    const hold = decision(lead,'sha',form,date)
    expect(hold).not.toHaveProperty('phone')
    expect(hold).not.toHaveProperty('address')
    expect(decisionsFile([saved,hold]).trim().split('\n')).toHaveLength(2)
    form.set('links','javascript:alert')
    expect(() => decision(lead,'sha',form,date)).toThrow(/public HTTPS/)
  })
})
