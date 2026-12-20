import {describe,expect,it} from 'vitest'
import {defaultSettings,elapsed,jobResults,readSettings,within,type Settings} from './board'
import {directory,initial,iso} from './test-support'
import {groupLocations} from './groups'
import {reconcile,safeEvent,support} from './corroboration'
import {jobMap} from './map'
import {defaults,type Fit,type Search} from '../opportunities/recommend'
import {center} from '../opportunities/geography'
import type {Ad,Listing,Pair} from './public'
import {prospects} from '../opportunities/evidence'
import {facts} from './facts'
import {dailyPicks,markSeen,readLookedAt} from './brief'

const now=Date.parse(iso(1))
function pair(i:number,ad:Partial<Ad>={},office='test-'+i):Pair {
  const o={...directory().visible[0],zip:'60540',city:'Naperville',location_id:office}
  const listing:Listing={ad:{...initial().jobs[0],id:'job-'+i.toString().padStart(24,'0'),office,...ad},
    observedAt:iso(1),statusAt:iso(1),firstObserved:iso(1),lastMaterialAt:null,lastActiveAt:iso(1),campaigns:1,reposts:0}
  return {listing,office:o}
}
function setup(rows:Pair[],options:Partial<Settings>={},stale=false) {
  const [x,y]=center('60540')!
  const unique=[...new Map(rows.map(r=>[r.listing.ad.office,r.office])).values()]
  const candidates=prospects(unique)
  const fits=candidates.map((candidate,i):Fit=>({
    row:{...candidate,point:[x+i*.2,y]},drive:[100+i*200,400+i*300,0],hits:[],exact:0,quality:0,role:false,eligible:true,all:true,
  }))
  const search={byId:new Map(fits.map(f=>[f.row.id,f])),matches:fits} as Search
  const settings={...defaultSettings,...options}
  const prefs={...defaults,home:'60540'}
  const result=jobResults(rows,[],search,prefs,settings,{ids:new Set(),stages:{}},now,stale)
  return {result,map:jobMap(search,result,settings)}
}
describe('daily office picks',()=>{
  it('uses only fresh matches and chooses distinct locations with different towns first',()=>{
    const rows=[pair(1),pair(2,{},'test-1'),pair(3),pair(4),pair(5),pair(6,{status:'inaccessible'})]
    for(const [i,p] of rows.entries()) {
      p.office.city=i<3?'Naperville':i===3?'Aurora':'Chicago'
      p.office.practice_name='Test office '+i
    }
    const picks=dailyPicks(setup(rows).result,defaultSettings,now)
    expect(picks.map(p=>p.match.office.city)).toEqual(['Naperville','Aurora','Chicago'])
    expect(dailyPicks(setup(rows,{},true).result,defaultSettings,now)).toEqual([])
    const one=dailyPicks(setup(rows.slice(0,2)).result,defaultSettings,now)
    expect(one).toHaveLength(1)
    expect(dailyPicks(setup([rows[5]]).result,defaultSettings,now)).toHaveLength(0)
  })
  it('leads with a new posting on the day of discovery but respects an explicit sort',()=>{
    const {result}=setup([pair(1),pair(2),pair(3)])
    const match=result.ranked[2]
    const event={job:match.ad.id,office:match.ad.office,binding:match.ad.binding,kind:'posted' as const,
      sources:[],changes:[],improved:false,at:iso(1),run:'test'}
    result.updates.push({match,event})
    expect(dailyPicks(result,defaultSettings,now)[0].match).toBe(match)
    expect(dailyPicks(result,{...defaultSettings,sort:'commute'},now)[0].match).toBe(result.ranked[0])
    expect(dailyPicks(result,defaultSettings,Date.parse(iso(2)))[0].match).toBe(result.ranked[0])
  })
  it('keeps progress local, strips foreign data, counts once and resets by calendar day',()=>{
    const day='2026-12-20',first=pair(1).listing.ad.id,second=pair(2).listing.ad.id
    expect(readLookedAt({day,ids:[first,'private-ref',first,'']})).toEqual({day,ids:[first]})
    const seen=markSeen(undefined,day,first)
    expect(markSeen(seen,day,first)).toBe(seen)
    expect(markSeen(seen,day,second)?.ids).toEqual([first,second])
    expect(markSeen(seen,'2026-12-21',second)?.ids).toEqual([second])
    expect(readLookedAt(null)).toBeUndefined()
  })
})
describe('one evidence model for list, locations and map',()=>{
  it('requires terms on the same ad, even at a shared office',()=>{
    const rows=[pair(1,{newGrads:'yes',schedule:'part'},'shared'),pair(2,{schedule:'full',timing:'class2027'},'shared')]
    expect(setup(rows,{flags:['grads','full']}).result.ranked).toHaveLength(0)
    const both=setup(rows)
    expect(both.result.ranked).toHaveLength(2)
    expect(both.map.dots.features).toHaveLength(1)
    expect(both.map.dots.features[0].properties?.value).toContain('2 ads')
    expect(both.map.legend[0].label).toBe('2027')
    expect(setup(rows,{flags:['grads']}).map.legend[0].label).toBe('New grads')
    expect(setup(rows,{},true).map.dots.features).toHaveLength(0)
  })
  it('compares the lower bound, refuses unit mixing and distinguishes draws',()=>{
    const rows=[
      pair(1,{compensation:{advertised:{min:600,max:1200,unit:'day'}}}),
      pair(2,{compensation:{guarantee:{kind:'recoverable_draw',amount:1200,unit:'day'}}}),
      pair(3,{compensation:{guarantee:{kind:'nonrecoverable',amount:800,unit:'day'}}}),
      pair(4,{compensation:{advertised:{min:300000,max:450000,unit:'year'}}}),
    ]
    const ids=(s:Partial<Settings>)=>setup(rows,s).result.ranked.map(m=>m.ad.id.slice(-1))
    expect(ids({minimum:700})).toEqual([])
    expect(ids({minimum:600})).toEqual(['1'])
    expect(ids({minimum:700,basis:'guaranteed'})).toEqual(['3'])
    expect(ids({minimum:850,basis:'guaranteed'})).toEqual([])
    expect(ids({flags:['guarantee']})).toEqual(['3'])
    expect(ids({minimum:200000,unit:'year'})).toEqual(['4'])
  })
  it('ranks evidence without deductions for unknowns and supports radius and commute',()=>{
    const rows=[pair(1,{timing:'class2027',clinical:undefined}),pair(2,{clinical:{mentorship:'on_site'}})]
    expect(setup(rows).result.ranked[0].flags.class2027).toBe(true)
    const {result}=setup(rows,{weights:{...defaultSettings.weights,mentor:3,graduate:0}})
    expect(result.ranked[0].flags.site).toBe(true)
    expect(result.ranked[1].points.every(p=>p.weight>0)).toBe(true)
    expect(setup(rows,{radius:3}).result.ranked).toHaveLength(1)
    expect(setup(rows,{sort:'commute'}).result.ranked.map(m=>m.seconds)).toEqual([500,1000])
    expect(setup(rows,{flags:['paid']}).result.ranked).toHaveLength(0)
  })
  it('keeps calendar windows consistent across midnight and daylight saving changes',()=>{
    expect(within('2025-09-28',7,now)).toBe(true)
    expect(within('2025-09-27',7,now)).toBe(false)
    expect(within(null,0,now)).toBe(false)
    expect(elapsed('2026-03-08T05:59:00Z','2026-03-08T06:00:00Z')).toBe(1)
    expect(elapsed('2026-11-01T06:00:00Z','2026-11-01T07:00:00Z')).toBe(0)
  })
  it('keeps optional unknown pins inside applicable location and private filters',()=>{
    const rows=[pair(1,{status:'expired'}),pair(2,{status:'inaccessible'}),pair(3,{schedule:'part'})]
    const pins=(opts:Partial<Settings>)=>setup(rows,{context:true,...opts}).map.dots.features.map(f=>f.properties?.id)
    expect(pins({})).toEqual(['test-1','test-2','test-3'])
    expect(pins({flags:['full']})).toEqual(['test-1','test-2'])
    expect(pins({radius:4})).toEqual(['test-1'])
    expect(pins({flags:['saved']})).toEqual([])
    expect(pins({practice:'dso'})).toEqual([])
    expect(setup(rows,{context:true},true).map.legend[0].label).toBe('Unknown')
  })
  it('groups only repeated terms sharing a careers page, keeping every individual ID',()=>{
    const rows=[1,2,3].map(i=>pair(i,{sources:[{key:'adp-12345'+i,type:'employer_ad',current:true,checked:'2025-10-04'}]}))
    for(const p of rows) p.office.profile={resources:{date:'2025-10-04',links:{jobs:'https://careers.example.org/'}}}
    rows[2].listing.ad.schedule='part'
    const {ranked}=setup(rows).result
    expect(groupLocations(ranked,'match').map(g=>g.length)).toEqual([2,1])
    expect(groupLocations(ranked,'match').flat().map(m=>m.ad.id)).toEqual(ranked.map(m=>m.ad.id))
    expect(groupLocations(ranked,'posted')).toHaveLength(3)
  })
  it('loads only recognized local settings',()=>{
    const s=readSettings('{"flags":["class2027","alien"],"sort":"private","period":8,"weights":{"grads":99},"centerZip":"anything"}')
    expect(s).toEqual({...defaultSettings,flags:['class2027']})
    expect(readSettings('{')).toBe(defaultSettings)
  })
  it('uses a same-ad note and suppresses conflicting evidence from both cards and timeline',()=>{
    const p=pair(1,{sources:[{key:'cds-flex',type:'society',current:true,checked:'2025-10-04'}],clinical:undefined})
    p.office.profile={notes:[{kind:'work',date:'2025-10-04',tags:['dentist_role'],scope:'office',
      text:'Ad offers mentoring and gives no salary figure. No schedule specified.',link:'https://www.cds.org/career/associate-dentist/'}]}
    const a=reconcile(p.listing,p.office).ad
    expect(a.compensation).toBeUndefined()
    expect(a.schedule).toBe('unspecified')
    expect(a.conflicts).toEqual(['pay','schedule'])
    expect(facts(a).guarantee).toBeUndefined()
    const event=safeEvent({job:a.id,office:a.office,binding:a.binding,at:iso(1),run:'test',kind:'updated',sources:a.sources,improved:true,
      changes:[{field:'Advertised pay',before:'$700',after:'$900'}]},a)
    expect(event.changes).toEqual([])
    expect(event.improved).toBe(false)
    expect(support(a,p.office).mentoring).toBe(true)
    p.office.profile.notes![0].text='No mentorship available. There is no possible partnership. Does not report 30 new patients per month.'
    expect(support(a,p.office)).toMatchObject({mentoring:false,growth:false,volume:false})
    p.office.profile.notes![0].text='Ad offers mentoring.'
    p.office.profile.notes![0].date='2024-02-15'
    expect(support(a,p.office).mentoring).toBe(false)
    p.office.profile.notes![0].date='2025-10-04'
    p.office.profile.notes![0].scope='practice'
    expect(support(a,p.office).mentoring).toBe(false)
    p.office.profile.notes![0].scope='office'
    p.office.profile.notes![0].link='https://example.org/careers'
    expect(support(a,p.office).mentoring).toBe(false)
  })
})
