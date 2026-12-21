import {describe,it,expect} from 'vitest'
import {areas} from '../directory/markets'
import type {LiveOffice} from '../directory/live-directory'
import type {Pair} from '../jobs/public'
import {center} from '../opportunities/geography'
import {createIndex,type Region} from '../opportunities/recommend'
import {checkGuideSnapshot,guideProjection} from '../opportunities/supply'
import {currentTrip,sampleTrip} from './drive'
import {availableTraits,emptyFilters,filterFor} from './filters'
import {benchmarks,compareText,featured,incomePosition,message,neighborhood,overview,pattern,readMarket,signals,stories,suggestedOffices} from './insights'
import {groups,inventory,reference,type AdMap,type Point,type Reference} from './model'

const bench:Reference={residents:2000,reach:2100,offices:12,population:25000,income:94000,density:2500}
const zips=Object.keys(areas).map(zip=>({zip,city:zip==='60108'?'Bloomingdale':'Nearby'}))
function office(id:number,zip:string,[longitude,latitude]:Point) {
  return {location_id:String(id),zip,city:'Example',practice_name:'Example '+id,latitude,longitude,
    address:id+' Main St',proof:{grade:'direct',sources:{site:'2026-12-01'},rule:'website'}} as LiveOffice
}
function market(n=16) {
  const visible=Array.from({length:n},(_,i)=>office(i,i<8?'60108':'60101',center(i===0?'60586':'60108')!))
  return createIndex({zips,visible},true)
}
function advertisement(id:string,graduate=false) {
  return {listing:{ad:{office:id,newGrads:graduate?'yes':'unknown'}}} as Pair
}
function comparison(local:number,nearby:number):Region {
  return {...market().byZip.get('60108')!,supplyFloor:Math.min(local*.8,nearby*.94),stronger:5,gap:undefined,
    market:{zip:'60108',city:'Example',offices:8,reviews:0,direct:5,withNotes:0,population:local*8,populationMargin:100,
      residents:local,residentMargin:13,income:105000,incomeMargin:3000},
    radius:{supply:20,ratio:nearby,population:nearby*20,coverage:.99,margin:99}}
}
describe('Area guide',()=>{
  it('rejects mixed and partial refreshes before replacing the visible guide',()=>{
    const i=market()
    const snapshot={zips,visible:i.rows.map(r=>r.office),removed:[],fetchedAt:'2026-12-20',latestCheckAt:null}
    const guide=guideProjection(snapshot)
    const full={...snapshot,guide}
    expect(()=>checkGuideSnapshot(full)).not.toThrow()
    expect(createIndex(full,true).byZip.get('60108')!.radius).toEqual(i.byZip.get('60108')!.radius)
    expect(()=>checkGuideSnapshot({...full,latestCheckAt:'2026-12-21'})).toThrow()
    expect(()=>checkGuideSnapshot({...full,visible:full.visible.slice(1)})).toThrow()
    expect(()=>checkGuideSnapshot({...full,visible:[...full.visible,full.visible[0]]})).toThrow()
    // A coordinate correction can leave every ZIP total unchanged, but
    // remove one office from the comparison circle.
    const moved=office(1,'60108',center('60586')!)
    expect(()=>checkGuideSnapshot({...full,visible:[full.visible[0],moved,...full.visible.slice(2)]})).toThrow()
    const relocated={...full.visible[1],coord_address:'Previous address'}
    const changed=guideProjection({...snapshot,visible:[full.visible[0],relocated,...full.visible.slice(2)]})
    const zip=changed.areas['60108']
    expect(zip.listed).toBe(8)
    expect(zip.mapped).toBe(7)
    expect(zip.radius?.missingPins).toBe(true)
    expect(zip.radius?.ratio).toBeUndefined()
    guide.areas['60108'].radius!.ratio=100000
    expect(()=>checkGuideSnapshot(full)).toThrow()
  })
  it('rebinds workplace pins to a refreshed address and stops using removed offices',()=>{
    const i=market(),ads:AdMap=new Map()
    const data=inventory(i,groups('overview',i,ads,['','']),'','overview',ads)
    const plan=sampleTrip(data.dots,'60108',false,data.byId.get('1'))!
    expect(currentTrip(plan,i)).toBe(plan)
    i.byId.get('1')!.point=center('60586')
    expect(currentTrip(plan,i).work.point).toEqual(center('60586'))
    i.byId.delete('1')
    expect(currentTrip(plan,i).work.missing).toBe(true)
  })
  it('compares both geographic scales and does not promote fragile or incomplete areas',()=>{
    expect(pattern(comparison(3800,3400),bench)).toBe('bothHigh')
    expect(pattern(comparison(1400,1600),bench)).toBe('bothLow')
    expect(pattern(comparison(3100,1450),bench)).toBe('outflow')
    expect(pattern(comparison(1500,3100),bench)).toBe('inflow')
    expect(pattern(comparison(2400,2450),bench)).toBe('typical')
    expect(readMarket(comparison(1500,3100),bench).why).toContain('3,100')
    const area=comparison(4100,4000)
    area.radius!.coverage=.94
    expect(pattern(area,bench)).toBe('limited')
    area.gap='Incomplete local data.'
    area.market.offices=3
    area.market.population=4400
    expect(pattern(area,bench)).toBe('small')
    expect(readMarket(area,bench).headline).toContain('Few offices')
    area.market.offices=0
    expect(readMarket(area,bench).headline).toContain('No listed')
    area.market.postal='po_box'
    expect(readMarket(area,bench).headline).toContain('No population')
  })
  it('omits unsupported differences and never formats a missing benchmark as NaN',()=>{
    const a=comparison(2400,2100),b=comparison(1200,2100)
    expect(compareText(a,b)).toMatch(/another ZIP/)
    b.zip=b.market.zip='60101'
    expect(compareText(a,b)).toContain('100% more')
    expect(incomePosition(a,bench)).toBe('higher')
    a.market.incomeMargin=18000
    expect(incomePosition(a,bench)).toBe('similar')
    a.market.incomeMargin=45000
    expect(incomePosition(a,bench)).toBeUndefined()
    a.market.incomeAbove=75000
    expect(incomePosition(a,bench)).toBeUndefined()
    expect(benchmarks(createIndex({zips:[],visible:[]})).owners).toBeUndefined()
  })
  it('joins buy-in, new graduate and hiring signals by office even when several ads share a pin',()=>{
    const i=market()
    const ads:AdMap=new Map([['1',[advertisement('1'),advertisement('1',true)]],['2',[advertisement('2')]]])
    for(const id of ['1','3','4'])i.byId.get(id)!.facts.set('partnership_path',{
      label:'Path',scope:'office',detail:'Practice',kind:id==='4'?'lead':'documented',
    })
    const defs=groups('overview',i,ads,['',''])
    const data=inventory(i,defs,'','overview',ads)
    const stats=signals(data,ads,bench)
    const s=stats.get('60108')!
    expect(s).toMatchObject({ads:3,grad:1,paths:2,both:1,programs:1})
    expect(s.local.ads).toBe(2)
    expect(overview(i,ads)).toMatchObject({ads:3,officesWithAds:2,grad:1,paths:2})
    expect(message(s,'overview',data,'')).toContain('1 office has a checked ad')
    expect(suggestedOffices(s,'overview',data,ads).map(d=>d.row.id)).toEqual(['1'])
    expect(availableTraits(data,true).get('partnership_path')).toBe(3)
    expect(availableTraits(data,false).get('partnership_path')).toBe(2)
    const picks=featured(stories(data,stats,bench,'overview'),'overview')
    expect(picks[0]).toMatchObject({kind:'buy',context:'1 with an undated ad'})
    const filter=filterFor({...emptyFilters,quick:['ads','newGrads','equity']},ads,new Set(),bench)
    const filtered=inventory(i,defs,'','overview',ads,filter)
    expect(filtered.lit).toBe(1)
    expect(availableTraits(filtered,true).get('partnership_path')).toBe(1)
    expect(filtered.available.get('equity')).toBe(1)
    const none=inventory(i,defs,'ad','overview',ads,filter)
    expect(none.lit).toBe(0)
    expect(availableTraits(none,true).size).toBe(0)
    expect(none.available.get('equity')).toBe(1)
    expect(filtered.dots.length).toBe(data.dots.length)
    expect(filtered.byZip.get('60108')!.region.radius).toEqual(s.local.region.radius)
    expect(neighborhood(s.local.region,filtered,ads)?.matches.map(d=>d.row.id)).toEqual(['1'])
    expect(neighborhood(s.local.region,filtered,ads)?.jobs).toHaveLength(2)
    const test={...emptyFilters,traits:['partnership_path']}
    for(const leads of [false,true]) {
      const include=filterFor({...test,leads},ads,new Set(),bench)!
      expect(include(i.byId.get('4')!,s.local.region)).toBe(leads)
    }
  })
  it('recomputes the circle from live points, including other ZIPs but excluding distant members of the ZIP',()=>{
    const ads:AdMap=new Map()
    for(const n of [16,17,10]) {
      const i=market(n)
      const data=inventory(i,groups('overview',i,ads,['','']),'','overview',ads)
      const r=i.byZip.get('60108')!
      const nearby=neighborhood(r,data,ads)
      expect(r.radius?.supply).toBe(n-1)
      expect(r.market.offices).toBe(8)
      if(n===10) {
        expect(nearby).toBeUndefined()
        expect(r.radius?.ratio).toBeUndefined()
      } else {
        expect(nearby?.other).toBe(n-8)
        expect(nearby?.dots).toHaveLength(n-1)
        expect(nearby?.dots.some(d=>d.row.id==='0')).toBe(false)
        expect(r.radius?.ratio).toBe(Math.round(r.radius!.population/(n-1)))
      }
    }
    const i=market()
    const partial=createIndex({zips:zips.filter(z=>z.zip==='60108'),visible:i.rows.map(r=>r.office)})
    expect(partial.byZip.get('60108')?.radius?.ratio).toBeUndefined()
    expect(reference(partial).reach).toBeUndefined()
  })
})
