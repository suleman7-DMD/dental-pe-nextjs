import {contours} from 'd3-contour'
import {layers,type PocketLayer} from './layers'
import type {Neighborhoods} from './pockets'
import type {Grid} from './geography'
import type {Point} from './model'
import {coordinates,world,clamp,frame,type Camera,type Size} from './viewport'
import {distanceMiles,radiusMiles} from '../opportunities/geography'
import {areas} from '../directory/markets'

export const flowColors=(day:boolean)=>day?
  ['#5144cd','#7468f8','#699cf9','#bbcce1','#ffc882','#ff893c','#ff4738']:
  ['#5240d8','#515bfb','#3b93ea','#696b96','#df627f','#ff774b','#ffbb46']
export const stops=[900,1300,1700,2100,2700,3500,4700]
export function validGrid(g:Grid) {
  return !!g && g.version===1 && Number.isInteger(g.width)&&g.width>0 &&
    Number.isInteger(g.height)&&g.height>0&&Number.isFinite(g.step)&&g.step>0 && g.miles===radiusMiles &&
    Array.isArray(g.left) && g.left.length===2 && g.left.every(Number.isFinite) &&
    Array.isArray(g.zips) && g.zips.length>0 && g.zips.every(z=>typeof z==='string'&&/^\d{5}$/.test(z)) &&
    new Set(g.zips).size===g.zips.length &&
    Array.isArray(g.population) && g.population.length===g.width*g.height && g.population.some(n=>n>0) &&
    g.population.every(n=>Number.isSafeInteger(n)&&n>=0)
}

export async function getGrid() {
  const response=await fetch('/data/explore-grid-v1.json')
  if(!response.ok)throw Error('Population grid unavailable')
  const g=await response.json() as Grid
  if(!validGrid(g))throw Error('Incomplete population grid')
  return g
}

// Office changes are applied to the unfiltered set. A small local sum per
// office is cheaper than testing every office at every grid sample.
export function sampleRatios(g:Grid,locations:Point[],zips:Set<string>) {
  const {width,height,step,population,left,miles}=g
  const count=new Uint32Array(width*height)
  const at=(i:number)=>coordinates([left[0]+step*(i%width+.5),left[1]+step*(Math.floor(i/width)+.5)])
  const centers=population.map((n,i)=>n?at(i):null)
  const radius=Math.ceil(miles/(step*360*50))+1
  for(const pt of locations) {
    const [u,v]=world(pt)
    const x=Math.floor((u-left[0])/step),y=Math.floor((v-left[1])/step)
    for(let j=Math.max(0,y-radius);j<=Math.min(height-1,y+radius);j++) {
      for(let i=Math.max(0,x-radius);i<=Math.min(width-1,x+radius);i++) {
        const k=j*width+i,center=centers[k]
        if(center&&distanceMiles(center,pt)<=miles)count[k]++
      }
    }
  }
  // If a ZIP drops out of the directory, suppress every sample touching its
  // bounds. The pinned population grid cannot imply new coverage on its own.
  const absent=g.zips.filter(zip=>!zips.has(zip)).map(zip=>areas[zip]?.bounds)
  const values=population.map((n,k)=>{
    if(!n || count[k]<10)return 0
    const [x,y]=centers[k]!
    if(absent.some(b=>!b || distanceMiles([x,y],[clamp(x,b[0],b[2]),clamp(y,b[1],b[3])])<=miles))return 0
    return n/count[k]
  })
  return {values,count}
}
function rgb(hex:string) {
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
}
function colorAt(colors:number[][],v:number,stops:number[]) {
  const i=clamp(stops.filter(n=>v>=n).length-1,0,stops.length-2)
  const t=clamp((v-stops[i])/(stops[i+1]-stops[i]),0,1)
  return colors[i].map((from,j)=>Math.round(from+(colors[i+1][j]-from)*t))
}
type Lattice=Pick<Grid,'step'|'width'|'height'|'left'>
export function pocketSurface(data:Neighborhoods,key:PocketLayer,day:boolean) {
  const values=Array<number>(data.grid.width*data.grid.height).fill(0)
  for(const sample of data.samples) {
    const v=layers[key].get(sample)
    // Keep measured zero distinct from an unsupported cell.
    if(v!=null)values[sample.id]=Math.max(v,1e-6)
  }
  return buildSurface(data.grid,values,day,layers[key])
}
export function buildSurface(grid:Lattice,values:number[],day:boolean,style?:{colors:string[];stops:number[]}) {
  const colors=(style?.colors??flowColors(day)).map(rgb)
  const scale=style?.stops??stops
  const {width:w,height:h}=grid
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d')!,img=c.createImageData(w,h)
  const smooth:number[]=[]
  // A symmetric low-pass filter softens sampling steps only. Unsupported
  // pixels remain transparent. The guide always uses unblurred counts.
  for(let i=0;i<values.length;i++){
    if(!values[i]) {smooth.push(0);continue}
    let total=0,weight=0
    const x=i%w,y=Math.floor(i/w)
    for(let row=Math.max(0,y-2);row<=Math.min(y+2,h-1);row++) {
      for(let col=Math.max(0,x-2);col<=Math.min(x+2,w-1);col++){
        const v=values[row*w+col]
        if(!v)continue
        const amt=Math.exp(-((row-y)**2+(col-x)**2)/3.2)
        weight+=amt;total+=Math.min(style?scale.at(-1)!*1.4:6500,v)*amt
      }
    }
    const value=total/weight
    smooth.push(value)
    const color=colorAt(colors,value,scale)
    img.data.set([...color,Math.round(255*Math.min(weight/9,1))],i*4)
  }
  c.putImageData(img,0,0)
  const lines=contours().size([w,h]).thresholds(style?scale.slice(1,-1):[1150,1450,1750,2050,2400,2800,3200,3800,4600])(smooth).map(layer=>{
    const path=new Path2D()
    for(const poly of layer.coordinates)for(const ring of poly) {
      let first=true
      for(const [x,y] of ring) {
        // Avoid drawing a manufactured cliff around a coverage hole.
        const i=clamp(Math.floor(x),0,w-1)+clamp(Math.floor(y),0,h-1)*w
        if(!values[i]||!values[i-1]||!values[i+1]||!values[i-w]||!values[i+w]){first=true;continue}
        if(first)path.moveTo(x,y)
        else path.lineTo(x,y)
        first=false
      }
    }
    return {path,value:layer.value}
  })
  return {grid,canvas,lines,custom:!!style}
}
export type Surface=ReturnType<typeof buildSurface>
export function drawSurface(c:CanvasRenderingContext2D,view:Camera,size:Size,field:Surface,day:boolean,opacity:number) {
  const f=frame(view,size),{grid,canvas,lines}=field
  const unit=grid.step*f.s
  c.save()
  c.translate(...f.project(grid.left))
  c.scale(unit,unit)
  c.imageSmoothingEnabled=true
  c.imageSmoothingQuality='high'
  c.globalAlpha=opacity
  c.drawImage(canvas,0,0)
  c.lineJoin='round'
  for(const {path,value} of lines) {
    c.lineWidth=(value===2050?1.1:.75)/unit
    c.strokeStyle=field.custom?(day?'#312559':'#f2f3ff'):day?(value>2100?'#ba3908':'#303fbb'):(value>2100?'#ffc29c':'#8bb5ff')
    c.globalAlpha=opacity*(field.custom?.28:value===2050?.55:.36)
    c.stroke(path)
  }
  c.restore()
}
