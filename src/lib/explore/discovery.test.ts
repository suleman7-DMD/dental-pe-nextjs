import {describe,expect,it} from 'vitest'
import type {Pair} from '../jobs/public'
import type {LiveOffice} from '../directory/live-directory'
import type {Times} from '../opportunities/recommend'
import {createIndex} from '../opportunities/recommend'
import {groups,inventory,type AdMap,type Point,type Reference} from './model'
import {geographicTours,hiringAreas,officeTours,targets} from './discovery'
import {durationDelta,inRange,reachable,weekSeconds,type Scenario} from './reach'
import {totals} from './drive'
import type {Pocket,Neighborhoods} from './pockets'
import {groupAddresses} from './local-labels'
import {prepare,visiblePins,hit,inFrame} from './viewport'

const point:Point=[-88.122955,41.641101]
const data=(entries:{address:string;point:Point}[])=>{
  const visible=entries.map(({point,address},i)=>({
    location_id:'p'+i,practice_name:'Sample '+i,zip:'60446',address,city:'Romeoville',latitude:point[1],longitude:point[0],
  } as LiveOffice))
  const index=createIndex({visible,zips:[{zip:'60446',city:'Romeoville'}]},true)
  const inv=inventory(index,groups('overview',index,new Map(),['','']),'','overview',new Map())
  return {index,inv}
}
const places=Array.from({length:7},(_,i)=>({address:(100+i)+' Example St',point:[point[0]+i*.002,point[1]] as Point}))
const {index,inv}=data(places)
const sample:Pocket={point,zip:'60446',town:{code:'demo',name:'Example',population:[100,102,104,105,106,110],units:80},
  id:1,population:60000,margin:2000,work:7000,resident:20000,income:150000,kids:30,built:3.1,inner:1700,offices:20,
  outside:8,strong:12,dso:3,independent:1,rosters:8,names:14,extended:4,mixed:2,expansion:0,ratio:3000,adjusted:2762}
function tours(...samples:Partial<Pocket>[]) {
  const n={samples:samples.map(s=>({...sample,...s})),mid:2000,pay:100000} as Neighborhoods
  return geographicTours(n,index,{residents:2000} as Reference)
}
const limits={out:15,back:20}
const times:Times=new Map([['p0',[900,1200,40]],['p1',[901,900,30]],['p2',[700,null,40]],['p3',null],
  ['p4',[800,870,15]],['p5',[650,1201,22]],['p6',[0,0,10]]])
function jobs(conflict=false):AdMap {
  const pair={listing:{ad:{newGrads:'yes',ownership:'equity',lastVerified:'2026-12-18',clinical:{mentorship:'yes'},
    conflicts:conflict?['graduates','mentorship','ownership']:[]}}} as unknown as Pair
  return new Map([['p0',[pair]],['p1',[pair]],['p6',[pair]]])
}

describe('Discovery screens',()=>{
  it('requires local demand, a stress test, and evidence for pocket suggestions',()=>{
    const s=tours({})
    for(const kind of ['affluent','families','outward','growth'] as const)expect(s[kind]).toHaveLength(1)
    for(const kind of ['independent','dso','workplace','sparse','contrast'] as const)expect(s[kind]).toBeUndefined()
    for(const reject of [{strong:4},{adjusted:null},{ratio:null},{inner:349}])expect(tours(reject)).toEqual({})
    expect(tours({adjusted:2400})).not.toHaveProperty('affluent')
    expect(tours({town:{...sample.town!,units:null}})).not.toHaveProperty('growth')
    expect(tours({independent:2,dso:6})).toHaveProperty('dso')
    expect(tours({offices:5,population:15000,ratio:null,adjusted:null})).toHaveProperty('sparse')
  })
  it('finds checked ads across offices without counting duplicate ads as additional locations',()=>{
    const n={samples:[sample]} as Neighborhoods
    const ads=jobs()
    ads.get('p0')!.push(ads.get('p0')![0])
    const [stop]=hiringAreas(n,index,ads)
    expect(stop.metric).toBe('3 offices · 1 ZIP')
    expect(stop.reason).toContain('4 checked ads. Posting date unknown for 4. 3 offices welcome')
    expect(targets(stop,inv.dots)).toHaveLength(3)
    expect(hiringAreas(n,index,new Map([['p0',ads.get('p0')!]]))).toEqual([])
    expect(hiringAreas(n,index,new Map())).toEqual([])
  })
  it('compares contrasting places in the same ZIP and separates workplace concentration',()=>{
    const other={id:2,point:[point[0],point[1]+.03] as Point,ratio:1200,work:100000,adjusted:1100,offices:50}
    const result=tours({},other)
    expect(result.contrast?.[0].site.point).toEqual(other.point)
    expect(result.contrast?.[0].against?.point).toEqual(point)
    expect(result.workplace?.[0].site.point).toEqual(other.point)
    expect(tours({},{...other,point})).not.toHaveProperty('contrast')
  })
  it('requires branch evidence or an unconflicted ad and enforces both drives',()=>{
    const travel={...limits,times}
    const t=officeTours(inv,jobs(),{},travel)
    expect(t.commute.map(s=>s.site.office)).toEqual(['p0'])
    expect(t.training[0].reason).toContain('Posting date unknown')
    expect(targets(t.equity[0],inv.dots).map(d=>d.row.id)).toEqual(['p0'])
    const excluded=officeTours(inv,jobs(true),{},travel)
    expect(excluded.training).toEqual([])
    expect(excluded.equity).toEqual([])
    expect(excluded.handoff).toEqual([])
    expect(excluded.openings).toEqual([])
  })
})
describe('Travel from a home pin',()=>{
  it('screens both legs using exact seconds and separates unmeasurable cases',()=>{
    expect(inRange([900,1200,2],limits)).toBe(true)
    expect(inRange([0,0,2],limits)).toBe(false)
    expect(inRange([0,null,2],limits)).toBe(false)
    const r=reachable(times,limits,inv.dots,jobs(),new Set(['p4']))
    expect(r.output.all.map(v=>v.dot.row.id)).toEqual(['p4','p0'])
    expect(r.output.saved.map(v=>v.dot.row.id)).toEqual(['p4'])
    expect(r.output.mentor.map(v=>v.dot.row.id)).toEqual(['p0'])
    expect(r).toMatchObject({unavailable:1,unsnapped:1,same:1})
  })
  it('compares workweeks without conflating return and outbound times or rounding each leg',()=>{
    const trip=(days:number)=>({schedule:{days},route:{morning:{seconds:861},evening:{seconds:939}}} as Scenario)
    expect(weekSeconds(trip(5).route,5)).toEqual(9000)
    expect(totals(trip(4).route,4)).toEqual(['30 min','2h','8h 40m'])
    expect(durationDelta(trip(4),trip(3))).toEqual('2h 10m less driving per month')
  })
})
describe('Individual practice pins',()=>{
  it('leaves all 25 co-located practices selectable by ring or hub with true origins',()=>{
    const {inv}=data(Array.from({length:25},(_,i)=>({address:'100 Example St, Ste '+i,point})))
    const size={width:390,height:600}
    const pins=visiblePins(prepare(inv.dots),{center:point,zoom:15},size)
    expect(inFrame(pins,size)).toHaveLength(25)
    expect(hit(pins,[195,300],6)).toHaveLength(25)
    expect(pins.every(p=>hit(pins,[p.x,p.y],6)[0]===p&&p.dot.point.join()===point.join())).toBe(true)
    const {sites,clusters}=groupAddresses(inv.dots)
    expect(sites[0].dots).toHaveLength(25)
    expect(clusters).toHaveLength(0)
  })
  it('does not collapse distant streets with the same name into one group',()=>{
    const {inv}=data([...places,{address:'431 Example St',point:[-87.63,41.88]}])
    const s=groupAddresses(inv.dots)
    expect(s.clusters).toHaveLength(1)
    expect(s.clusters[0].dots).toHaveLength(places.length)
    expect(s.along.has('p7')).toBe(false)
  })
})
