import {describe,expect,it} from 'vitest'
import {matchMarkets} from './peers'
import type {Neighborhoods,Pocket} from './pockets'
import type {Measurement} from './study'

function pin(income=100000) {
  return {
    study:{site:{point:[-88,41.8],zip:'60100'},range:{value:3,unit:'mi'}},
    demand:{population:60000,medianIncome:{value:income,topCoded:income===200000},under18Pct:20,
      employment:{resident:20000,work:16000}},gap:'',ratio:3000,adjusted:2700,
  } as Measurement
}
function places(...samples:Partial<Pocket>[]) {
  return {samples:samples.map((s,i)=>({
    id:i+1,zip:String(60101+i),point:[-87.85+i*.1,41.8],population:60000,income:100000,kids:20,inner:1100,
    resident:18000,work:17000,ratio:2400,adjusted:2200,...s,
  }))} as Neighborhoods
}
describe('three-mile demographic peers',()=>{
  it('matches on demand before measuring differences in supply and keeps one point per ZIP',()=>{
    const result=matchMarkets(pin(),places(
      {zip:'60105',income:106000,ratio:5700},{zip:'60105',income:100100,ratio:3100},
      {ratio:5100,adjusted:4700,income:102000},{ratio:1200,adjusted:1100,income:98500},
    ))!
    expect(result.matches.map(p=>p.sample.id)).toEqual([2,4,3])
    expect(result.mid).toBe(3100)
    expect(result.choices.map(p=>[p.why,p.sample.id])).toEqual([['Closest match',2],['Lighter supply',3],['Heavier supply',4]])
  })
  it('excludes overlapping areas, unsuitable densities, weak samples and different workplace patterns',()=>{
    const result=matchMarkets(pin(),places({point:[-87.94,41.8]},{zip:'60100'},{ratio:null},
      {income:80000},{population:45001,kids:16},{inner:849},{kids:24.1},{work:40000},{work:1000},{population:44999}))!
    expect(result.matches.map(p=>p.sample.id)).toEqual([5])
  })
  it('treats censored medians separately, respects coverage gaps and requires a consistent scale',()=>{
    const markets=places({income:195000},{income:200000})
    const m=pin(200000)
    expect(matchMarkets(m,markets)?.mid).toBe(2400)
    expect(matchMarkets(m,markets)?.matches.map(s=>s.sample.id)).toEqual([2])
    expect(matchMarkets({...m,gap:'Incomplete'},markets)).toBeUndefined()
    expect(matchMarkets({...m,demand:{...m.demand,medianIncome:null}},markets)).toBeUndefined()
    expect(matchMarkets({...m,study:{...m.study,range:{unit:'mi',value:4}}},markets)).toBeUndefined()
  })
  it('declines a lighter-supply conclusion when the difference vanishes with one extra office',()=>{
    const results=matchMarkets(pin(),places({},{income:90000,ratio:3500,adjusted:3200}))!
    expect(results.choices.map(s=>s.why)).toEqual(['Closest match','Similar market'])
  })
})
