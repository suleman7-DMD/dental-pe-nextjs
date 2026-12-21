import {describe,expect,it} from 'vitest'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {containsPoint,summarizeDemand,type Area,type DemandDataset} from '../maps/catchment'
import {center,populationCircle} from '../opportunities/geography'
import type {LiveOffice} from '../directory/live-directory'
import {createIndex} from '../opportunities/recommend'
import {geography,market,stressedRatio,type ContextData} from './study'
import {coordinates} from './viewport'
import {footprint,polygonIndex,validRange,type Range} from './footprint'
import {groups,inventory,type Point} from './model'
import {capacityTest,evidence,adDate} from './assessment'
import version from './market-version.json'
import type {Listing} from '../jobs/public'

const load=(name:string)=>readFileSync('public/data/'+name)
const blocks=load('catchments/demand.json'),packed=load('market-context-v1.json')
const data=JSON.parse(blocks.toString()) as DemandDataset
const context=JSON.parse(packed.toString()) as ContextData
const geo=geography(data,context)
const scope=new Set(context.zips)
const research=(p:Point,miles:number)=>footprint(geo.coverage,p,{unit:'mi',value:miles})
const a:Point=[-88.122955,41.641101],b:Point=[-88.12378,41.606489],c:Point=[-88.081022,41.652142]
const site={point:a,zip:'60446'}
const sample={site,range:{unit:'mi',value:4} as Range}

function example(n=13) {
  const visible=Array.from({length:n},(_,i)=>({
    location_id:String(i),zip:'60446',city:'Romeoville',practice_name:'Demo '+i,
    address:i+' Main St',latitude:a[1],longitude:a[0]+i/100000,
    profile:{roster:i<2?{count:8,scope:i?'practice':'office',date:'2026-12-01',link:'https://example.org/'}:undefined},
  } as LiveOffice))
  const index=createIndex({visible,zips:context.zips.map(zip=>({zip,city:zip}))},true)
  const inv=inventory(index,groups('overview',index,new Map(),['','']),'','overview',new Map(),()=>false)
  return {index,inv,model:market(geo,index,inv)}
}

describe('Point studies',()=>{
  it('binds the block assignment to this exact demand file, including row order',()=>{
    expect(createHash('sha256').update(blocks).digest('hex')).toEqual(version.demand)
    expect(createHash('sha256').update(packed).digest('hex')).toEqual(version.context)
    expect(context.blocks).toHaveLength(data.anchors.length)
    expect(context.grid.samples.every(([i,z,p])=>i<context.grid.width*context.grid.height&&!!context.zips[z-1]&&(!p||context.places[p-1]))).toBe(true)
  })
  it('applies one consistent rounding rule to a point and its lighter-supply test on the map',()=>{
    // The two 0.4 fractions would move this half-integer down one person.
    expect(stressedRatio(59999.6,2000.4,31)).toBe(1813)
    expect(stressedRatio(59999.6,2000.4,31)).toBe(stressedRatio(60000,2000,31))
  })
  it('reproduces Romeoville and changes at the actual pin, even within one ZIP',()=>{
    for(const [p,miles,n] of [[a,1,8020],[a,3,59878],[a,4,91960],[a,5,147242],[b,4,94498],[c,4,89167],[center('60446')!,4,83283]] as [Point,number,number][]) {
      const f=research(p,miles)
      expect(f.partial).toBe(false)
      expect(Math.round(geo.demand(f,scope).population!)).toBe(n)
    }
    expect(research([-87.54,41.675],4).partial).toBe(true)
  })
  it('retains commercial blocks and reproduces direct 2024 WAC and RAC file sums',()=>{
    const {counts,extra}=context.workforce
    expect(counts).toHaveLength(5*(extra.length+data.anchors.length))
    // Independent sums from JT01 using the Census crosswalk's block coordinates.
    const cases:[Point,number,number,number,number,number,number][]=[
      [a,4,49718,45786,5136,1189,3147],[b,4,29909,46997,3891,1782,1691],
      [c,4,62439,43805,5892,4225,3490],[[-87.63,41.88],3,865344,178677,26965,93339,88283],
    ]
    for(const [p,r,work,resident,retail,education,health] of cases) {
      const jobs=geo.demand(research(p,r),scope).employment
      expect(jobs).toMatchObject({work,resident,retail,education,health})
      expect(jobs.balance).toBeCloseTo(work/resident,5)
    }
    expect(geo.demand(research([-87.54,41.675],4),scope).employment.balance).toBeNull()
  })
  it('checks all supported ZIP centers and a subset of demographic lattice points independently',()=>{
    for(const z of scope) {
      const baseline=populationCircle(z)
      if(!baseline)continue
      const d=geo.demand(research(center(z)!,4),scope)
      expect(Math.round(d.population!),z).toBe(baseline.population)
      expect(Math.round(d.populationMoe),z).toBe(baseline.margin)
    }
    const {width,step,left,samples}=context.grid
    for(let j=0;j<samples.length;j+=331) {
      const [i,,,pop,margin,income,kids,built,,work,resident]=samples[j]
      const p=coordinates([left[0]+step*(i%width+.5),left[1]+step*(Math.floor(i/width)+.5)])
      const f=research(p,3)
      expect(f.partial).toBe(false)
      const d=geo.demand(f,scope)
      expect(d.employment).toMatchObject({work,resident})
      expect([d.population!,d.populationMoe,d.medianIncome!.value,10*d.under18Pct!,10*d.recentHousingPct!].map(Math.round))
        .toEqual([pop,margin,income,kids,built])
    }
  })
  it('measures road polygons with holes, inclusive boundaries and islands just like the detailed map',()=>{
    const box=(x:number,y:number,w:number)=>[[x,y],[x+w,y],[x+w,y+w],[x,y+w],[x,y]]
    const g:Area={type:'MultiPolygon',coordinates:[[box(-88.15,41.61,.05),box(-88.14,41.62,.01)],[box(-88.08,41.65,.02)]]}
    const indexed=polygonIndex(g)
    for(let i=0;i<30;i++)for(let j=0;j<20;j++){
      const x=-88.16+i*.005,y=41.59+j*.005
      expect(indexed.inside(x,y)).toBe(containsPoint(g,x,y))
    }
    const measured=geo.demand(footprint(geo.coverage,a,{unit:'min',value:15},g),scope)
    const classic=summarizeDemand(g,data)
    expect(measured.population).toBeCloseTo(classic.population!,6)
    expect(measured.households).toBeCloseTo(classic.households!,6)
    expect(measured.medianIncome!.value).toBeCloseTo(classic.medianIncome!.value,6)
    expect(measured.populationMoe).toBeCloseTo(classic.populationMoe,6)
    expect(()=>footprint(geo.coverage,a,{unit:'min',value:10})).toThrow()
    for(const value of [-3,0,.1,Infinity,NaN,16])expect(validRange({unit:'mi',value})).toBe(false)
  })
  it('counts all competitors even when filtered and reacts to edition changes',()=>{
    const {index,inv,model}=example()
    const result=model.measure(sample)
    expect(inv.lit).toBe(0)
    expect(result.ratio).toBe(7074)
    expect(result.adjusted).toBe(Math.round((91960-Math.round(result.demand.populationMoe))/14))
    expect(example(14).model.measure(sample).ratio).toBe(6569)
    const pair=model.overlap(result,model.measure({...sample,site:{...site,point:b}}))
    expect(pair.offices).toBe(13)
    expect(pair.parts!.map(Math.round)).toEqual([31914,60046,34452])
    const far=model.measure({...sample,site:{zip:'60606',point:[-87.63,41.88]}})
    const separate=model.overlap(result,far)
    expect(separate.residents).toBe(0)
    expect(separate.parts?.[0]).toBeCloseTo(result.demand.population!,5)
    expect(pair.residents).toBeGreaterThan(0)
    expect(pair.residents).toBeLessThan(result.demand.population!)
    expect(example(0).model.measure(sample).ratio).toBeNull()
    expect(example(2).model.measure(sample).fragile).toBe(true)
    index.rows[0].point=undefined
    expect(market(geo,index,inv).measure(sample).ratio).toBeNull()
    index.regions=index.regions.filter(r=>r.zip!=='60446')
    expect(market(geo,index,inv).measure(sample).demand.trackedPopulationPct).toBeLessThan(95)
  })
  it('keeps shared rosters out of the capacity what-if and unknown dates unknown',()=>{
    const {model}=example()
    const m=model.measure(sample),f=evidence(m.dots,new Map())
    expect(f.names).toBe(8)
    expect(f.roster).toHaveLength(1)
    expect(capacityTest(m,f,0)?.ratio).toEqual(m.ratio)
    expect(capacityTest(m,f,1)?.units).toBe(20)
    expect(capacityTest(m,f,1.1)).toBeUndefined()
    expect(adDate({ad:{posted:null,lastVerified:'2026-12-21'}} as Listing)).toBe('Posting date unknown · Checked 2026-12-21')
  })
})
