import {describe,expect,it} from 'vitest'
import {adSource,linkAds,officeBinding,parseFeed,type DailyAd} from './daily-jobs'
import type {LiveOffice} from './live-directory'

const p={location_id:'0123456789abcdff',practice_name:'Test Practice',city:'Skokie',
  address:'123 Example Ave, Ste 301',state:'IL',zip:'60077',phone:null,website:null,
  proof:{grade:'direct'}} as LiveOffice
const ad:DailyAd={office:p.location_id!,binding:'1'.repeat(64),source:'adp-123456',posted:null,
  timing:'unspecified',newGrads:true,advertised:null,change:'found',schedule:'full'}
const feed={version:1 as const,checkedAt:'2025-01-01T08:00:00-05:00',jobs:[ad]}
describe('Public job checks',()=>{
  it('keeps new grad eligibility separate from class recruiting',()=>{
    expect(parseFeed(feed).jobs[0].timing).toBe('unspecified')
    expect(adSource('indeed-0123456789abcdef')?.[1]).toBeUndefined()
  })
  it('rejects unknown fields, contacts, duplicate ads, unsafe links and invalid facts',()=>{
    expect(()=>parseFeed({...feed,private:true})).toThrow()
    expect(()=>parseFeed({...feed,jobs:[ad,ad]})).toThrow()
    expect(()=>parseFeed({...feed,jobs:[]})).toThrow()
    expect(()=>parseFeed(feed,0)).toThrow()
    for(const patch of [{phone:'anything'},{posted:'2024-02-31'},{posted:'2026-01-03'},
      {source:'https://example.org/wrong'},{source:'adp-123456?email=test'},{newGrads:'yes'},
      {advertised:[300,200,'day']},{change:'posted'},{timing:'start-agreed'}]) {
      expect(()=>parseFeed({...feed,jobs:[{...ad,...patch}]})).toThrow()
    }
  })
  it('requires a unique verified ID and the same contact, office and suite',async()=>{
    const bound={...feed,jobs:[{...ad,binding:await officeBinding(p)}]}
    expect(await linkAds(bound,[p])).toHaveLength(1)
    const unrelated={...p,location_id:'iema-1234567'}
    for(const offices of [[],[p,p],[unrelated],[{...p,proof:undefined}],
      [{...p,address:'123 Example Ave, Ste 401'}],[{...p,practice_name:'Replacement'}],
      [{...p,phone:'changed'}],[{...p,archive:{reason:null,date:'2025-01-02'}}]]) {
      expect(await linkAds(bound,offices)).toEqual([])
    }
  })
})