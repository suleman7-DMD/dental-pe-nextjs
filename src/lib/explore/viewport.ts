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
  const z=clamp(zoom,5.35,17.8)
  const [x,y]=world(f.point(from))
  const p=coordinates([x+(size.width/2-to[0])/scale(z),y+(size.height/2-to[1])/scale(z)])
  // On phones the map's useful center can be high above the bottom sheet.
  // Allow for that offset at low zoom without losing regional pan limits.
  const pad=size.width<=800?Math.max(0,size.height*.36*270/scale(z)-.12):0
  return {zoom:z,center:[clamp(p[0],-89.1,-87.28),clamp(p[1],40.95-pad,42.7)]}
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
export function tourBox(size:Size):Box {
  const {width:w,height:h}=size
  if(w<=800 && !(w>=600&&h<465))return {
    left:29,top:h<870?72:41,right:w-(h<840?29:71),bottom:Math.max(135,h*.42-(h<535?99:109)),
  }
  const b=visibleBox(size,false,false,true)
  return {left:b.left+21,right:b.right-33,top:b.top+40,bottom:b.bottom-20}
}
export function fit(points:Point[],size:Size,box:Box,maxZoom=15):Camera {
  if(!points.length) return {center:[-87.97,41.84],zoom:8}
  let x=1,y=1,X=0,Y=0
  for(const p of points) {
    const [u,v]=world(p)
    x=Math.min(x,u);y=Math.min(y,v);X=Math.max(X,u);Y=Math.max(Y,v)
  }
  const ratio=Math.min(Math.max(80,box.right-box.left)/(X-x),Math.max(50,box.bottom-box.top)/(Y-y))
  const zoom=clamp(Math.log2(ratio/512),5.35,maxZoom)
  return slide({center:coordinates([(x+X)/2,(y+Y)/2]),zoom},[size.width/2,size.height/2],[(box.left+box.right)/2,(box.top+box.bottom)/2],zoom,size)
}
export type PreparedDot={dot:Dot;pos:Point;order:number;total:number}
export type Hub={x:number;y:number;radius:number;count:number;point:Point}
export type Pin={dot:Dot;x:number;y:number;origin?:Point;hub?:Hub}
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
  const stacks=new Map<string,Pin[]>()
  for(const {dot,pos,total} of items) {
    const [x,y]=f.project(pos)
    if(x< -80 || y< -80 || x>size.width+80 || y>size.height+80)continue
    const pin:Pin={dot,x,y}
    pins.push(pin)
    if(total<2||view.zoom<13)continue
    const id=dot.point.join(',')
    if(!stacks.has(id))stacks.set(id,[])
    stacks.get(id)!.push(pin)
  }
  if(!stacks.size)return pins
  const circles:Hub[]=[]
  function arrange(x:number,y:number,r:number) {
    const free=(u:number,v:number)=>circles.every(h=>(h.x-u)**2+(h.y-v)**2>=(h.radius+r+4)**2)
    if(free(x,y))return [x,y]
    for(let delta=12;delta<=180;delta+=9)for(let k=0;k<16;k++) {
      const u=x+delta*Math.cos(Math.PI*k/8),v=y+delta*Math.sin(Math.PI*k/8)
      if(u<r||v<r||u>size.width-r||v>size.height-r)continue
      if(free(u,v))return [u,v]
    }
    return [x,y]
  }
  // A compact ring for one shared pin, with a selectable center for opening
  // the full list. Keep true coordinates on every dot for metrics and routes.
  for(const batch of [...stacks.values()].sort((a,b)=>b.length-a.length)) {
    const point:Point=[batch[0].x,batch[0].y]
    const count=batch.length
    const tracks:{radius:number;n:number}[]=[]
    for(let i=0;i<count;) {
      const radius=count<5?11:23+tracks.length*17
      const n=Math.min(count-i,Math.floor(radius*2*Math.PI/15))
      tracks.push({radius,n})
      i+=n
    }
    // Distribute stragglers over both rings instead of isolating a single dot.
    if(tracks.length>1) {
      const last=tracks.at(-1)!,prev=tracks.at(-2)!
      const shift=Math.max(0,Math.floor((prev.n-last.n)/2))
      last.n+=shift;prev.n-=shift
    }
    const radius=tracks.at(-1)!.radius+9
    const [x,y]=arrange(...point,radius)
    const hub={x,y,point,radius,count}
    circles.push(hub)
    let i=0
    for(const t of tracks)for(let j=0;j<t.n;j++) {
      const pin=batch[i++],theta=2*Math.PI*j/t.n-Math.PI/2
      pin.origin=point
      pin.hub=hub
      pin.x=x+t.radius*Math.cos(theta)
      pin.y=y+t.radius*Math.sin(theta)
    }
  }
  for(const p of pins) {
    if(p.hub)continue
    const [x,y]=arrange(p.x,p.y,6)
    if(x===p.x&&y===p.y)continue
    p.origin=[p.x,p.y]
    p.x=x;p.y=y
    circles.push({x,y,point:p.origin,radius:6,count:1})
  }
  return pins
}
export function hit(pins:Pin[],[u,v]:Point,radius:number) {
  const group=pins.find(p=>p.hub&&p.hub.count>=5&&Math.hypot(p.hub.x-u,p.hub.y-v)<=11)?.hub
  if(group)return pins.filter(p=>p.hub===group)
  const found:{pin:Pin;distance:number}[]=[]
  for(const pin of pins) {
    if(Math.abs(pin.x-u)>radius || Math.abs(pin.y-v)>radius) continue
    const distance=Math.hypot(pin.x-u,pin.y-v)
    if(distance<=radius) found.push({pin,distance})
  }
  return found.sort((a,b)=>Number(b.pin.dot.highlight)-Number(a.pin.dot.highlight) || a.distance-b.distance ||
    Number(a.pin.dot.bin.id==='office')-Number(b.pin.dot.bin.id==='office')).map(v=>v.pin)
}
