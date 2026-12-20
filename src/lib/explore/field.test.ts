import {readFileSync} from 'node:fs'
import {describe,expect,it} from 'vitest'
import {center,distanceMiles,populationCircle} from '../opportunities/geography'
import {areas} from '../directory/markets'
import type {DemandDataset} from '../maps/catchment'
import {sampleRatios,validGrid} from './field'
import {coordinates,world} from './viewport'
import {people,type Grid} from './geography'
import type {Point} from './model'

const sample:Grid={version:1,width:1,height:1,step:.000025,miles:4,left:world(center('60108')!),population:[20000],zips:['60108']}
const read=<T,>(file:string)=>JSON.parse(readFileSync('public/data/'+file,'utf8')) as T

describe('Four-mile surface',()=>{
  it('rejects damaged population payloads',()=>{
    expect(validGrid(sample)).toBe(true)
    for(const patch of [{width:-1},{height:2},{version:2},{left:[0]},{step:Infinity},{zips:['60108','60108']},
      {zips:['']},{miles:2},{population:[null]},{population:[0]},{population:[Infinity]},{population:[-1]}])
      expect(validGrid({...sample,...patch} as Grid)).toBe(false)
  })
  it('rebuilds counts on coordinate change and masks lost coverage or small denominators',()=>{
    const scope=new Set(sample.zips)
    const locations=Array.from({length:10},()=>center('60108')!)
    expect(sampleRatios(sample,locations,scope).values).toEqual([2000])
    expect(sampleRatios(sample,locations,new Set()).values).toEqual([0])
    locations[5]=center('60540')!
    const changed=sampleRatios(sample,locations,scope)
    expect(changed.count[0]).toBe(9)
    expect(changed.values).toEqual([0])
  })
  it('matches independent block sums on the lakefront and inland and excludes land outside the modeled region',()=>{
    const grid=read<Grid>('explore-grid-v1.json')
    const {tracts,anchors}=read<DemandDataset>('catchments/demand.json')
    expect(validGrid(grid)).toBe(true)
    expect(grid.zips.length).toBe(Object.keys(people).length)
    for(const row of Object.values(people))for(const [key,value] of Object.entries(row)) {
      expect(value).toBeGreaterThanOrEqual(0)
      if(key!=='households')expect(value).toBeLessThanOrEqual(100)
    }
    function residents([x,y]:Point) {
      const weights=new Map<number,number>()
      for(const [lon,lat,t,p] of anchors) {
        if(((x-lon)*51.47)**2+((y-lat)*69.05)**2>16)continue
        weights.set(t,(weights.get(t)??0)+p)
      }
      let total=0
      for(const [i,pop] of weights)if(pop)total+=tracts[i].population!*pop/tracts[i].blockPopulation
      return Math.round(total)
    }
    for(const zip of ['60614','60611','60108','60446','60586']) {
      const p=center(zip)!
      const circle=populationCircle(zip)!
      expect(circle.population).toBe(residents(p))
      expect(areas[zip].bounds).toBeTruthy()
      const [u,v]=world(p)
      const i=Math.floor((u-grid.left[0])/grid.step),j=Math.floor((v-grid.left[1])/grid.step)
      const q=coordinates([grid.left[0]+(i+.5)*grid.step,grid.left[1]+(j+.5)*grid.step])
      expect(distanceMiles(p,q)).toBeLessThan(.4)
      expect(grid.population[j*grid.width+i]).toBe(residents(q))
    }
    expect(populationCircle('60633')).toBeUndefined()
  })
})
