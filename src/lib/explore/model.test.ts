import {describe,expect,it} from 'vitest'
import {createIndex,type Region} from '../opportunities/recommend'
import type {LiveOffice} from '../directory/live-directory'
import type {CommuteResult} from '../maps/commute'
import type {Pair} from '../jobs/public'
import {areaPaint,balance,currentAds,groups,incomeRead,inventory,marketRead,median,reference,shadeValue,sharedSites,tour,type Lens,type Point,type Reference,type Traits} from './model'
import {clock,totals} from './drive'
import {fit,frame,hit,prepare,slide,visibleBox,visiblePins} from './viewport'

function sample() {
  const visible=Array.from({length:8},(_,i)=>({
    location_id:String(i),zip:'60540',city:'Naperville',practice_name:'Example office '+i,
    address:(i===7?1:i)+' Main Street',website:i<=1?'https://www.offices.org':'https://dental'+i+'.org',
    latitude:41.77,longitude:-88.14,proof:{grade:'direct',sources:{site:'2026-12-01'},rule:'website'},
  } as LiveOffice))
  const index=createIndex({visible,zips:[{zip:'60540',city:'Naperville'}]})
  function set(n:number,k:string,lead=false) {
    index.rows[n].facts.set(k,{scope:'office',label:k,detail:'source',kind:lead?'lead':'documented'})
  }
  set(0,'fee_for_service');set(0,'network')
  set(1,'network')
  set(2,'fee_for_service',true)
  set(2,'network',true)
  set(3,'fee_for_service')
  set(4,'network',true)
  set(5,'local_support');set(5,'dso')
  set(6,'dso');set(6,'fqhc')
  set(7,'independent',true)
  return index
}
function map(lens:Lens,active='',traits:Traits=['fee_for_service','network']) {
  const index=sample()
  return inventory(index,groups(lens,index,new Map(),traits),active,lens,new Map())
}
const bench:Reference={residents:2000,income:90000,offices:13,population:25000,reach:2300,density:4000}
function region(local=1600,surrounding=1750):Region {
  return {...sample().regions[0],supplyFloor:1000,gap:undefined,
    radius:{supply:20,population:35000,margin:250,coverage:.99,ratio:surrounding},
    market:{residents:local,offices:8,population:local*8,zip:'60540',city:'Naperville',income:50000,incomeMargin:1000,
      reviews:0,direct:8,withNotes:0}}
}

describe('Explore reads the public index',()=>{
  it('keeps one dot per office and mutually exclusive keys despite overlapping signals',()=>{
    const practice=map('practice'),fees=map('fees')
    expect(practice.dots).toHaveLength(8)
    expect(practice.bins.reduce((n,b)=>n+b.count,0)).toBe(8)
    expect(practice.byId.get('5')?.bin.id).toBe('local_support')
    expect(practice.byId.get('6')?.bin.id).toBe('fqhc')
    expect(practice.byId.get('7')?.bin.id).not.toBe('ownership')
    expect(fees.byId.get('0')?.bin.id).toBe('overlap')
    expect(fees.byId.get('2')?.bin.id).toBe('unknown')
    expect(sharedSites(practice.dots).get('0')?.offices).toHaveLength(2)
    expect(sharedSites(practice.dots).has('7')).toBe(false)
  })
  it('keeps trait leads separate and all-office denominators unchanged while highlighting',()=>{
    const a=map('compare'),b=map('compare','both')
    expect(a.byId.get('0')?.bin.id).toBe('both')
    expect(a.byId.get('2')?.bin.id).toBe('jointLead')
    expect(a.byId.get('4')?.bin.id).toBe('leadB')
    expect(a.lit).toBe(3)
    expect(b.lit).toBe(1)
    const local=b.byZip.get('60540')!
    expect(local.region.market.residents).toBe(a.byZip.get('60540')?.region.market.residents)
    expect(shadeValue(local,'share',bench)).toBe(1/8)
    expect(map('compare','',['network','']).bins.map(b=>b.id)).not.toContain('both')
  })
  it('picks up a newly registered criterion and current office changes without a named preset',()=>{
    const index=sample()
    const key='future_public_fact'
    index.byOption.set(key,{id:key,label:'New fact',group:'practice',help:'A future public tag'})
    const definitions=groups('compare',index,new Map(),[key,''])
    const before=inventory(index,definitions,'a','compare',new Map())
    index.rows[3].facts.set(key,{kind:'documented',label:'New',scope:'office',detail:'Verified'})
    const after=inventory(index,definitions,'a','compare',new Map())
    expect(before.lit).toBe(0)
    expect(after.lit).toBe(1)
    expect(after.byId.get('3')?.bin.label).toBe('New fact')
    expect(tour(after,'compare','share',reference(index))[0].zip).toBe('60540')
  })
  it('keeps multiple fresh ads at one pin and suppresses expired, failed and stale checks',()=>{
    const now=Date.parse('2026-12-20T18:30Z')
    const pairs=['ad_visible','confirmed_open','expired','missing','inaccessible'].map((status,i)=>({listing:{
      observedAt:new Date(now-30000).toISOString(),ad:{status,id:'job-'+i,office:'1'}
    }} as Pair))
    const ads=currentAds(pairs,now,false)
    expect(ads.get('1')).toHaveLength(2)
    expect(currentAds(pairs,now,true).size).toBe(0)
    expect(currentAds(pairs,now+48*3600000,false).size).toBe(0)
    const index=sample()
    expect(inventory(index,groups('hiring',index,ads,['','']),'','hiring',ads).byId.get('1')?.bin.id).toBe('confirmed')
  })
})
describe('ZIP comparisons',()=>{
  it('withholds sparse or imprecise supply and income comparisons',()=>{
    const r=region()
    expect(median([1,undefined,5,2,9])).toBe(4)
    expect(balance(r,bench)).toBe(0)
    r.market.incomeMargin=27000
    expect(balance(r,bench)).toBeUndefined()
    expect(incomeRead(r,bench)).toContain('uncertain')
    const entry=map('market').byZip.get('60540')!
    entry.region={...r,supplyFloor:undefined,gap:'Limited data.'}
    expect(areaPaint(entry,'supply',bench)).toBeUndefined()
    expect(areaPaint(entry,'income',bench)).toBeUndefined()
    expect(areaPaint(entry,'reach',bench)).toBeUndefined()
    expect(areaPaint(entry,'balance',bench)).toBeUndefined()
    expect(marketRead(entry.region,bench)).toContain('Limited data')
  })
  it('spots cross-border reversals and small populations',()=>{
    expect(marketRead(region(3400,1650),bench)).toContain('1,650')
    expect(marketRead(region(1200,3200),bench)).toContain('3,200')
    expect(marketRead(region(),bench)).toContain('small')
    const r=region(2900)
    expect(balance(r,bench)).toBe(2)
    r.market.income=100000
    expect(balance(r,bench)).toBe(3)
    expect(marketRead({...r,market:{...r.market,offices:0}},bench)).toContain('Check coverage')
  })
})
describe('map interactions and static commutes',()=>{
  it('keeps the location under the cursor fixed as the map zooms',()=>{
    const camera={center:[-87.98,41.88] as Point,zoom:9.4},size={width:1350,height:700},p:Point=[410,203]
    const original=frame(camera,size).point(p)
    const next=slide(camera,p,p,11.25,size)
    const projected=frame(next,size).screen(original)
    expect(projected[0]).toBeCloseTo(p[0])
    expect(projected[1]).toBeCloseTo(p[1])
  })
  it('retains every member of a shared building then fans out at street level',()=>{
    const size={width:390,height:670},all=prepare(map('practice').dots)
    const view={center:all[0].dot.point,zoom:10}
    const low=visiblePins(all,view,size)
    expect(hit(low,[195,335],3)).toHaveLength(8)
    const high=visiblePins(all,{...view,zoom:15},size)
    expect(new Set(high.map(p=>p.x+','+p.y)).size).toBe(8)
    expect(high.every(p=>p.origin)).toBe(true)
  })
  it('fits route endpoints in the unobscured area across screen sizes',()=>{
    const p:Point[]=[[-88.09,41.75],[-88.15,41.8]]
    for(const [width,height] of [[320,428],[390,690],[820,570],[1440,770]]) {
      const size={width,height},box=visibleBox(size,true)
      const f=frame(fit(p,size,box),size)
      for(const [x,y] of p.map(f.screen)) {
        expect(x).toBeGreaterThanOrEqual(box.left-.01);expect(x).toBeLessThanOrEqual(box.right+.01)
        expect(y).toBeGreaterThanOrEqual(box.top-.01);expect(y).toBeLessThanOrEqual(box.bottom+.01)
      }
    }
  })
  it('adds both legs before rounding and accounts for the chosen days',()=>{
    const drive={morning:{seconds:1200},evening:{seconds:1500}} as CommuteResult
    expect(totals(drive,4)).toEqual(['45 min','3h','13h'])
    expect(totals(drive,5)).toEqual(['45 min','3h 45m','16h 15m'])
    expect(clock('23:50',1200)).toBe('12:10 AM +1d')
    expect(clock('',1200)).toBe('—')
  })
})
