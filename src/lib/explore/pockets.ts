import {areas} from '../directory/markets'
import {distanceMiles} from '../opportunities/geography'
import type {Index} from '../opportunities/recommend'
import {atOffice,officeTag} from './assessment'
import {spatialIndex,X,Y} from './footprint'
import {median,type Point} from './model'
import {stressedRatio,supplyScope,type Geography,type Town} from './study'
import {clamp,coordinates} from './viewport'

export interface Pocket {
  point:Point;zip:string;town?:Town;id:number;population:number;margin:number
  work:number;resident:number;income:number;kids:number;built:number;inner:number;offices:number;strong:number
  outside:number;dso:number;independent:number;rosters:number;names:number;extended:number
  mixed:number;expansion:number;ratio:number|null;adjusted:number|null
}

// Build spatial indicators from all offices, independent of the visual filter.
// A dot participates in every circle it lies in, including overlapping pockets.
export function neighborhoods(geo:Geography,index:Index) {
  const {grid,zips,places}=geo.context
  const {scope,missing}=supplyScope(index)
  const uncertain=[...missing,...zips.filter(z=>!scope.has(z)).map(z=>areas[z]?.bounds)]
  const rows=index.rows.flatMap(r=>r.point?[{
    point:r.point,zip:r.zip,described:r.strong,dso:atOffice(r,'dso'),independent:atOffice(r,'independent'),
    names:r.names,extended:atOffice(r,'saturday')||atOffice(r,'sunday')||atOffice(r,'evening'),
    mixed:officeTag(r,'multispecialty'),expansion:officeTag(r,'opened')||officeTag(r,'permit'),
  }]:[])
  const near=spatialIndex(rows,r=>r.point)
  const {left,width,step,miles}=grid
  const samples:Pocket[]=[]
  for(const [id,zone,town,population,margin,income,kids,built,inner,work,resident] of grid.samples) {
    const point=coordinates([left[0]+step*(id%width+.5),left[1]+step*(Math.floor(id/width)+.5)])
    const [x,y]=point,zip=zips[zone-1]
    if(!scope.has(zip)||uncertain.some(b=>!b||distanceMiles(point,[clamp(x,b[0],b[2]),clamp(y,b[1],b[3])])<=miles))continue
    let offices=0,strong=0,outside=0,dso=0,independent=0,names=0,rosters=0,extended=0,mixed=0,expansion=0
    near([x-miles/X,y-miles/Y,x+miles/X,y+miles/Y],r=>{
      if(((x-r.point[0])*X)**2+((y-r.point[1])*Y)**2>miles*miles)return
      offices++
      if(r.zip!==zip)outside++
      if(r.described)strong++
      if(r.dso)dso++
      if(r.independent)independent++
      if(r.extended)extended++
      if(r.names){rosters++;names+=r.names}
      if(r.mixed)mixed++
      if(r.expansion)expansion++
    })
    samples.push({id,point,zip,work,resident,town:places[town-1],population,margin,income,kids:kids/10,built:built/10,
      inner,offices,outside,strong,dso,independent,names,rosters,extended,mixed,expansion,
      ratio:offices>=10?Math.round(population/offices):null,
      adjusted:offices>=10?stressedRatio(population,margin,offices):null})
  }
  const mid=median(samples.map(s=>s.ratio??undefined))
  const pay=median(samples.map(s=>s.income))
  return {grid,samples,mid,pay}
}
export type Neighborhoods=ReturnType<typeof neighborhoods>
