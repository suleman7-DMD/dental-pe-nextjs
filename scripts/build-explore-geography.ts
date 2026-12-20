// npm run explore:geography. Offline, deterministic. Rebuild whenever the
// pinned Census blocks, tracts or ZIP shapes change. Never embeds offices.
import {readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {areaBounds,pointTest,summarizeDemand,type Area,type DemandDataset} from '../src/lib/maps/catchment'
import {coordinates,world} from '../src/lib/explore/viewport'
import {center,distanceMiles,radiusMiles} from '../src/lib/opportunities/geography'
import places from '../src/lib/opportunities/places.json'
import type {Shapes} from '../src/lib/explore/paint'
import type {Context,Grid} from '../src/lib/explore/geography'

function load<T>(name:string):T {
  return JSON.parse(readFileSync('public/data/'+name,'utf8'))
}
const demand=load<DemandDataset>('catchments/demand.json')
const shapes=load<Shapes>('chicago-zctas-2020.geojson').features
const states=load<GeoJSON.FeatureCollection<Area,{state:string}>>('states-2025.geojson')
const region=load<GeoJSON.Feature<Area>>('catchments/region.geojson')
const modeled=pointTest(region.geometry)
const indiana=pointTest(states.features.find(s=>s.properties.state==='IN')!.geometry)
assert.equal(demand.version,1)
assert.ok(demand.tracts.length && demand.anchors.length && shapes.length)
assert.deepEqual([...new Set(demand.tracts.map(t=>t.id.slice(0,5)))].sort(),
  ['17031','17037','17043','17063','17089','17091','17093','17097','17111','17197'])
assert.ok(demand.tracts.every(t=>t.population!=null&&t.populationMoe!=null))
const zones=shapes.map(f=>({zip:f.properties.zip,test:pointTest(f.geometry),bounds:areaBounds(f.geometry)}))
// Last match wins along a simplified boundary, as in build-place-context.py.
const zipAt=(x:number,y:number)=>zones.findLast(s=>s.test(x,y))?.zip
const west=Math.min(...zones.map(s=>s.bounds[0])),south=Math.min(...zones.map(s=>s.bounds[1]))
const east=Math.max(...zones.map(s=>s.bounds[2])),north=Math.max(...zones.map(s=>s.bounds[3]))
// Equally spaced Web Mercator sample centers, approximately 1/2 mile apart.
// Counts use true local mile offsets, not a circle in pixel coordinates.
const left=world([west,north]),right=world([east,south])
const step=.5/51.47/360
const width=Math.ceil((right[0]-left[0])/step),height=Math.ceil((right[1]-left[1])/step)
const cells=Array.from({length:width*height},(_,i)=>({
  point:coordinates([left[0]+step*(i%width+.5),left[1]+step*(Math.floor(i/width)+.5)]),
  pop:0,tracked:0,variance:0,missing:false,
}))
const delta=Math.ceil(radiusMiles/.48)+1
const points=demand.tracts.map(()=>[] as DemandDataset['anchors'])
const assigned=new Map<DemandDataset['anchors'][number],string|undefined>()
for(const a of demand.anchors) if(a[3])points[a[2]].push(a)
for(const [idx,blocks] of points.entries()) {
  const tract=demand.tracts[idx]
  assert.ok(!tract.population || tract.blockPopulation>0)
  const parts=new Map<number,number>()
  for(const block of blocks) {
    const [x,y,,p]=block
    const [u,v]=world([x,y])
    const xx=Math.floor((u-left[0])/step),yy=Math.floor((v-left[1])/step)
    if(xx< -delta || yy< -delta || xx>=width+delta || yy>=height+delta)continue
    const w=p/tract.blockPopulation
    const inScope=zipAt(x,y)
    assigned.set(block,inScope)
    for(let row=Math.max(0,yy-delta);row<=Math.min(height-1,yy+delta);row++){
      for(let col=Math.max(0,xx-delta);col<=Math.min(width-1,xx+delta);col++){
        const n=row*width+col,c=cells[n]
        if(distanceMiles([x,y],c.point)>radiusMiles)continue
        if(tract.population==null || tract.populationMoe==null) {c.missing=true;continue}
        parts.set(n,(parts.get(n)||0)+w)
        c.pop+=w*tract.population
        if(inScope)c.tracked+=w*tract.population
      }
    }
  }
  // Combine weights within a tract before propagating population margins.
  for(const [i,w] of parts)cells[i].variance+=(w*(tract.populationMoe??0))**2
}
// Tract polygons omit Lake Michigan and inland water. All populated blocks in
// the Cook/Lake County shoreline strip are in the 10 whole counties above.
// Never extend this exception into Indiana, Wisconsin or the rest of the grid.
function covered([lon,lat]:number[]) {
  for(let i=0;i<96;i++) {
    const a=i*Math.PI/48,x=lon+radiusMiles*Math.cos(a)/51.47,y=lat+radiusMiles*Math.sin(a)/69.05
    if(indiana(x,y))return false
    if(!modeled(x,y) && !(x> -87.9 && y>41.76 && y<42.45))return false
  }
  return true
}
const grid:Grid={version:1,width,height,left,step,miles:radiusMiles,zips:zones.map(s=>s.zip).sort(),population:cells.map(c=>{
  if(c.missing || c.pop<5000 || c.tracked/c.pop<.95 || Math.sqrt(c.variance)>c.pop*.2)return 0
  if(!zipAt(...c.point) || !covered(c.point))return 0
  return Math.round(c.pop)
})}
assert.ok(grid.population.some(n=>n>0))
// For the guide use the exact population-center point, never the closest
// rendered pixel. Store ZIP contributions so coverage can be rechecked when
// the directory changes. Leave the original, fully inland circles untouched.
const shoreline:Record<string,{population:number;margin:number;byZip:Record<string,number>}>={}
for(const [zip,place] of Object.entries(places)) {
  const anchor=center(zip)
  if(!anchor || 'circle' in place || !covered(anchor))continue
  const byZip:Record<string,number>={}
  let population=0,variance=0
  for(const [j,blocks] of points.entries()) {
    const t=demand.tracts[j]
    let weight=0
    for(const b of blocks) {
      if(distanceMiles(anchor,b)>radiusMiles)continue
      assert.ok(assigned.has(b))
      const w=b[3]/t.blockPopulation,n=w*t.population!,code=assigned.get(b)
      weight+=w
      population+=n
      if(code)byZip[code]=(byZip[code]||0)+n
    }
    variance+=(weight*t.populationMoe!)**2
  }
  if(population>0)shoreline[zip]={population:Math.round(population),margin:Math.round(Math.sqrt(variance)),
    byZip:Object.fromEntries(Object.entries(byZip).map(([k,n])=>[k,Math.round(n)]))}
}
console.log(Object.keys(shoreline).length+' supplemental circles')
writeFileSync('src/lib/opportunities/shoreline.json','{\n'+Object.entries(shoreline).map(([k,p])=>'  "'+k+'": '+JSON.stringify(p)).join(',\n')+'\n}\n')
const people:Record<string,Context>={}
const pct=(n:number|null)=>n==null?undefined:Math.round(n*10)/10
for(const f of shapes) {
  const m=summarizeDemand(f.geometry,demand)
  if(!m.population || m.missingTracts)continue
  const context={
    under18:pct(m.under18Pct),over65:pct(m.over65Pct),bachelors:pct(m.bachelorsPct),
    owners:pct(m.ownerOccupiedPct),newHomes:pct(m.recentHousingPct),highIncome:pct(m.highIncomePct),
    households:m.households?Math.round(m.households):undefined,
  }
  for(const [k,v] of Object.entries(context))if(v!=null && k!=='households')assert.ok(v>=0 && v<=100)
  people[f.properties.zip]=context
}
writeFileSync('src/lib/explore/people.json','{\n'+Object.entries(people).map(([k,p])=>'  "'+k+'": '+JSON.stringify(p)).join(',\n')+'\n}\n')
writeFileSync('public/data/explore-grid-v1.json',JSON.stringify(grid)+'\n')
console.log(Object.keys(people).length+' areas · '+grid.population.filter(Boolean).length+' comparable '+radiusMiles+'-mile samples · '+demand.vintage+' ACS')
