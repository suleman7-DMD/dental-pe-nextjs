import type {Dot,Point} from './model'

export type Size={width:number;height:number}
export type Camera={center:Point;zoom:number}
export type Box={left:number;top:number;right:number;bottom:number}
export const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v))
export const scale=(zoom:number)=>512*Math.pow(2,zoom)
export function world([lon,lat]:number[]):Point {
  return [(lon+180)/360,(1-Math.asinh(Math.tan(Math.PI*lat/180))/Math.PI)/2]
}
export function coordinates([x,y]:Point):Point {
  return [x*360-180,Math.atan(Math.sinh((1-2*y)*Math.PI))*180/Math.PI]
}
export function frame(camera:Camera,size:Size) {
  const s=scale(camera.zoom), [x,y]=world(camera.center)
  const left=size.width/2-x*s,top=size.height/2-y*s
  const project=([u,v]:Point):Point=>[left+u*s,top+v*s]
  return {s,left,top,project,screen:(p:number[])=>project(world(p)),point:([a,b]:Point)=>coordinates([(a-left)/s,(b-top)/s])}
}
export function slide(camera:Camera,from:Point,to:Point,zoom:number,size:Size):Camera {
  const f=frame(camera,size)
  const z=clamp(zoom,6.7,17.8)
  const [x,y]=world(f.point(from))
  const p=coordinates([x+(size.width/2-to[0])/scale(z),y+(size.height/2-to[1])/scale(z)])
  return {zoom:z,center:[clamp(p[0],-89.1,-87.28),clamp(p[1],40.95,42.7)]}
}
export const midpoint=(a:Point,b:Point):Point=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
export function visibleBox(size:Size,drive=false,compact=false,focus=false):Box {
  const {width:w,height:h}=size
  if(w>=600 && h<465)return {left:focus||drive?35:48,top:drive?96:23,
    right:focus||drive?w-Math.min(310,w*.41)-31:w-48,bottom:Math.max(150,h-78)}
  if(w<=800) {
    if(h<360)return {left:14,top:37,right:focus||drive?w-304:w-50,bottom:h-53}
    if(drive)return {left:42,top:74,right:w-72,bottom:Math.max(124,compact?h-184:h*.43-40)}
    if(focus)return {left:24,top:52,right:w-52,bottom:Math.max(121,compact?h-177:h*.4-53)}
    return {left:14,top:h<520?85:110,right:w-45,bottom:Math.max(160,h-(h<520?93:117))}
  }
  if(focus||drive)return {left:drive?85:46,top:drive?116:56,right:w-(w<=1035?327:377),bottom:Math.max(h-(drive?126:104),160)}
  return {left:Math.max(60,Math.min(255,w*.18)),top:25,right:w-Math.max(75,Math.min(255,w*.18)),bottom:Math.max(h-84,140)}
}
export function fit(points:Point[],size:Size,box:Box,maxZoom=15):Camera {
  if(!points.length) return {center:[-87.97,41.84],zoom:8}
  let x=1,y=1,X=0,Y=0
  for(const p of points) {
    const [u,v]=world(p)
    x=Math.min(x,u);y=Math.min(y,v);X=Math.max(X,u);Y=Math.max(Y,v)
  }
  const ratio=Math.min(Math.max(80,box.right-box.left)/(X-x),Math.max(50,box.bottom-box.top)/(Y-y))
  const zoom=clamp(Math.log2(ratio/512),6.7,maxZoom)
  return slide({center:coordinates([(x+X)/2,(y+Y)/2]),zoom},[size.width/2,size.height/2],[(box.left+box.right)/2,(box.top+box.bottom)/2],zoom,size)
}
export type PreparedDot={dot:Dot;pos:Point;order:number;total:number}
export type Pin={dot:Dot;x:number;y:number;origin?:Point}
// Camera bookmarks only. They never partition offices or define a market.
export const bookmarks:{
  label:string;bounds:[Point,Point]
}[]=[
  {label:'Chicago',bounds:[[-87.88,41.72],[-87.54,42.02]]},
  {label:'North Shore',bounds:[[-87.94,41.98],[-87.63,42.26]]},
  {label:'Northwest suburbs',bounds:[[-88.33,41.94],[-87.86,42.16]]},
  {label:'West suburbs',bounds:[[-88.23,41.76],[-87.76,41.97]]},
  {label:'Fox Valley',bounds:[[-88.46,41.64],[-88.09,41.98]]},
  {label:'Southwest suburbs',bounds:[[-88.3,41.46],[-87.84,41.76]]},
  {label:'South suburbs',bounds:[[-87.98,41.49],[-87.53,41.76]]},
]
export function inFrame(pins:Pin[],size:Size) {
  return pins.flatMap(p=>{
    const [x,y]=p.origin||[p.x,p.y]
    return x>=0 && y>=0 && x<=size.width && y<=size.height?[p.dot]:[]
  })
}
export function prepare(dots:Dot[]):PreparedDot[] {
  const groups=new Map<string,PreparedDot[]>()
  const all=dots.map(dot=>{
    const key=dot.point.join(',')
    const batch=groups.get(key)??[]
    const entry={dot,pos:world(dot.point),order:batch.length,total:1}
    batch.push(entry)
    groups.set(key,batch)
    return entry
  })
  for(const batch of groups.values()) for(const d of batch) d.total=batch.length
  return all
}
export function visiblePins(items:PreparedDot[],view:Camera,size:Size):Pin[] {
  const f=frame(view,size)
  const pins:Pin[]=[]
  for(const {dot,pos,total,order} of items) {
    const [x,y]=f.project(pos)
    if(x< -60 || y< -60 || x>size.width+60 || y>size.height+60) continue
    if(total===1 || view.zoom<13) pins.push({dot,x,y})
    else {
      const angle=2*Math.PI*order/total
      const radius=Math.max(10,total*3.2)
      pins.push({dot,x:x+radius*Math.cos(angle),y:y+radius*Math.sin(angle),origin:[x,y]})
    }
  }
  return pins
}
export function hit(pins:Pin[],[u,v]:Point,radius:number) {
  const found:{pin:Pin;distance:number}[]=[]
  for(const pin of pins) {
    if(Math.abs(pin.x-u)>radius || Math.abs(pin.y-v)>radius) continue
    const distance=Math.hypot(pin.x-u,pin.y-v)
    if(distance<=radius) found.push({pin,distance})
  }
  return found.sort((a,b)=>Number(b.pin.dot.highlight)-Number(a.pin.dot.highlight) || a.distance-b.distance ||
    Number(a.pin.dot.bin.id==='office')-Number(b.pin.dot.bin.id==='office')).map(v=>v.pin)
}
