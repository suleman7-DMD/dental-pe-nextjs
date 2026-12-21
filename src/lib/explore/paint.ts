import type {StyleSpecification} from 'maplibre-gl'
import type {CommuteResult} from '../maps/commute'
import {pointTest,type Area} from '../maps/catchment'
import {center,circleShape} from '../opportunities/geography'
import {areaPaint,palette,type Dot,type Inventory,type Lens,type Point,type Reference,type Shade} from './model'
import {clamp,frame,world,type Camera,type Pin,type Size} from './viewport'
import {isLayer} from './layers'
import {drawSurface,type Surface} from './field'
import {drawBubbles,type Bubble} from './annotations'

export type Shapes=GeoJSON.FeatureCollection<Area,{zip:string}>
export type Outline={zip:string;path:Path2D;test:(lon:number,lat:number)=>boolean}
export type Skin={day:boolean;opacity:number;shade:Shade;lens:Lens;labels:boolean;boundaries:boolean;callouts:boolean;bubbles:Bubble}
export type District=Outline & {color?:string}
type Ctx=CanvasRenderingContext2D
// Store vertices in local, zoom-11 pixels. With fractional world units
// WebKit simplifies the stroke before applying the transform, cutting across
// real corners even though the fill and the hit test preserve them.
const origin=world([-88,42])
const pathUnits=512*2**11
function mapPath(shape:Area) {
  const path=new Path2D()
  const poly=shape.type==='Polygon'?[shape.coordinates]:shape.coordinates
  for(const rings of poly) for(const ring of rings) {
    for(const [i,p] of ring.entries()) {
      const [x,y]=world(p)
      const u=(x-origin[0])*pathUnits,v=(y-origin[1])*pathUnits
      if(!i) path.moveTo(u,v)
      else path.lineTo(u,v)
    }
    path.closePath()
  }
  return path
}
export function outlines(data:Shapes):Outline[] {
  return data.features.map(f=>({zip:f.properties.zip,path:mapPath(f.geometry),test:pointTest(f.geometry)}))
}
// Preserve the lake and state lines if street tiles or WebGL are unavailable.
// These paths use the exact camera transform used by dots and ZIPs.
export async function localLand() {
  const response=await fetch('/data/states-2025.geojson')
  if(!response.ok)throw Error('Regional outlines unavailable')
  const shapes=await response.json() as GeoJSON.FeatureCollection<Area,{state:string}>
  return shapes.features.filter(f=>['IL','WI','IN','IA','MI','MO','OH','KY','MN'].includes(f.properties.state)).map(f=>mapPath(f.geometry))
}
export function paintLand(c:Ctx,view:Camera,size:Size,day:boolean,paths:Path2D[]) {
  const f=frame(view,size)
  c.save()
  c.fillStyle=day?'#bddff8':'#0c1225'
  c.fillRect(0,0,size.width,size.height)
  boundary(c,f,1)
  c.strokeStyle=day?'#bcc0d2':'#565574'
  c.fillStyle=day?'#f1f1f4':'#1e2236'
  for(const path of paths){c.fill(path,'evenodd');c.stroke(path)}
  c.restore()
}
export function districts(shapes:Outline[],data:Inventory,shade:Shade,bench:Reference):District[] {
  return shapes.flatMap(s=>{
    const local=data.byZip.get(s.zip)
    return local?[{...s,color:areaPaint(local,shade,bench)}]:[]
  })
}
export function baseStyle(style:StyleSpecification,day:boolean) {
  const copy=structuredClone(style)
  for(const layer of copy.layers) {
    if(layer.type==='symbol') {
      if(!layer.id.startsWith('label_') || /state|country|continent|city|village|town/.test(layer.id)) {
        layer.layout={...layer.layout,visibility:'none'}
      } else {
        layer.minzoom=Math.max(layer.minzoom||0,12)
        if(!day) layer.paint={...layer.paint,'text-color':'#9cb0c5','text-halo-color':'#152631','text-halo-width':1.5}
      }
    }
    if(layer.type==='background') layer.paint={'background-color':day?'#f1f1f4':'#161929'}
    if(layer.type==='fill') {
      const color=day?
        /water/.test(layer.id)?'#bddff8':/park|wood|grass/.test(layer.id)?'#dcece2':
          /building/.test(layer.id)?'#d7d8e7':/sand/.test(layer.id)?'#f5ede3':'#eeeeef':
        /water/.test(layer.id)?'#0c1225':/park|wood|grass/.test(layer.id)?'#192537':
          /building/.test(layer.id)?'#30334d':'#1e2236'
      layer.paint={...layer.paint,'fill-color':color,'fill-outline-color':color}
    }
    if(layer.type==='line') {
      const color=day?
        /water/.test(layer.id)?'#b5d6f2':/boundary/.test(layer.id)?'#b2b3cc':/casing/.test(layer.id)?'#cfd3e2':'#ffffff':
        /water/.test(layer.id)?'#111932':/boundary/.test(layer.id)?'#565574':/casing/.test(layer.id)?'#14172b':
          /motorway/.test(layer.id)?'#464a66':'#343854'
      layer.paint={...layer.paint,'line-color':color}
    }
  }
  return copy
}
export function surface(canvas:HTMLCanvasElement,size:Size) {
  const ratio=Math.min(2.5,window.devicePixelRatio||1)
  const w=Math.round(size.width*ratio),h=Math.round(size.height*ratio)
  if(canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h}
  const c=canvas.getContext('2d')!
  c.setTransform(ratio,0,0,ratio,0,0)
  c.clearRect(0,0,size.width,size.height)
  return c
}
function boundary(c:Ctx,f:ReturnType<typeof frame>,line:number) {
  const [x,y]=f.project(origin)
  c.translate(x,y)
  const pixel=f.s/pathUnits
  c.scale(pixel,pixel)
  c.lineWidth=line/pixel
  c.lineJoin='round'
}
export function highlight(c:Ctx,view:Camera,size:Size,area:District|undefined,zipColor:string,pin?:Pin,site?:Dot[],showRing=false) {
  const f=frame(view,size)
  if(area) {
    c.save()
    boundary(c,f,1.8)
    c.strokeStyle=zipColor
    c.fillStyle=zipColor+(view.zoom>=13?'0a':'19')
    c.fill(area.path,'evenodd')
    c.stroke(area.path)
    c.restore()
    if(showRing) {
      const circle=circleShape(area.zip).features[0]?.geometry.coordinates[0]
      if(circle) {
        c.save()
        c.beginPath()
        for(const pt of circle)c.lineTo(...f.screen(pt))
        c.strokeStyle=zipColor
        c.lineWidth=1.7
        c.setLineDash([5,5])
        c.stroke()
        c.restore()
      }
    }
  }
  if(pin) {
    if(site) {
      c.save()
      c.strokeStyle=zipColor
      for(const other of site) {
        if(other===pin.dot)continue
        const [x,y]=f.screen(other.point)
        const bend=Math.min(45,Math.hypot(x-pin.x,y-pin.y)*.19)
        c.lineWidth=1.3
        c.globalAlpha=.62
        c.beginPath();c.moveTo(pin.x,pin.y)
        c.quadraticCurveTo((pin.x+x)/2+bend,(pin.y+y)/2-bend,x,y)
        c.stroke()
        c.globalAlpha=.98;c.lineWidth=1.8
        c.beginPath();c.arc(x,y,7,0,2*Math.PI);c.stroke()
      }
      c.restore()
    }
    c.strokeStyle=zipColor
    c.lineWidth=2
    c.beginPath();c.arc(pin.x,pin.y,10,0,2*Math.PI);c.stroke()
  }
}
function drawHeat(c:Ctx,pins:Pin[],size:Size,opacity:number,zoom:number,day:boolean) {
  // A screen-space intensity field, never a measure of market demand. Work at
  // quarter resolution and blend a radial kernel for each highlighted point.
  const tmp=document.createElement('canvas')
  tmp.width=Math.ceil(size.width/4);tmp.height=Math.ceil(size.height/4)
  const ctx=tmp.getContext('2d')!
  const lit=pins.reduce((n,p)=>n+Number(p.dot.highlight),0)
  const r=clamp(2**(zoom-7),lit<150?8:5,12)
  const kernel=document.createElement('canvas')
  kernel.width=kernel.height=Math.ceil(r*2)
  const k=kernel.getContext('2d')!
  const g=k.createRadialGradient(r,r,0,r,r,r)
  const strength=clamp(5/Math.sqrt(lit||1),.09,.5)
  g.addColorStop(0,'rgba(0,0,0,'+strength+')')
  g.addColorStop(.5,'rgba(0,0,0,'+strength*.35+')')
  g.addColorStop(1,'transparent')
  k.fillStyle=g;k.fillRect(0,0,kernel.width,kernel.height)
  for(const p of pins) if(p.dot.highlight)ctx.drawImage(kernel,p.x/4-r,p.y/4-r)
  const color=ctx.getImageData(0,0,tmp.width,tmp.height),data=color.data
  const stops=day?[[51,63,183],[72,52,200],[207,50,147],[235,82,21],[240,173,38]]:[[58,68,219],[84,74,217],[218,63,176],[255,120,81],[255,224,103]]
  for(let i=0;i<data.length;i+=4) {
    if(!data[i+3])continue
    const v=data[i+3]/255, n=v*3.999, j=Math.floor(n)
    for(let t=0;t<3;t++) data[i+t]=stops[j][t]+(stops[j+1][t]-stops[j][t])*(n-j)
    data[i+3]=Math.min(255,640*v)*opacity
  }
  ctx.putImageData(color,0,0)
  c.drawImage(tmp,0,0,size.width,size.height)
}
function dotSize(zoom:number) {
  return clamp(2.15+.68*(zoom-8.5),1.35,7.1)
}
function paintDots(c:Ctx,pins:Pin[],view:Camera,skin:Skin,data:Inventory,saved:Set<string>,ads:Set<string>) {
  const size=dotSize(view.zoom)
  const light=skin.day
  const spotlight=!!data.chosen || data.filtered || skin.lens==='hiring' || skin.lens==='compare'
  const outline=light?'#ffffff':'#0c0b25'
  const fx=spotlight && data.lit<400
  c.save()
  c.lineWidth=1.2
  c.strokeStyle=light?'#44428677':'#ebeaffaa'
  for(const {x,y,origin,hub} of pins)if(origin&&!hub) {
    c.beginPath();c.moveTo(...origin);c.lineTo(x,y);c.stroke()
  }
  for(const h of new Set(pins.flatMap(p=>p.hub?[p.hub]:[]))) {
    c.strokeStyle=light?'#4940aa88':'#d9d7ffad'
    c.beginPath();c.moveTo(...h.point);c.lineTo(h.x,h.y);c.stroke()
    c.beginPath();c.arc(h.x,h.y,h.radius,0,Math.PI*2)
    c.fillStyle=light?'#ffffffaf':'#161933a8';c.fill();c.stroke()
    if(h.count>=5) {
      c.beginPath();c.arc(h.x,h.y,12,0,Math.PI*2)
      c.fillStyle=light?'#5047dd':'#b9b4ff';c.fill()
      c.fillStyle=outline;c.textAlign='center';c.textBaseline='middle';c.font='bold 11px system-ui'
      c.fillText(String(h.count),h.x,h.y)
    }
  }
  c.restore()
  let last=''
  for(const p of pins) {
    const {dot:{row,bin,highlight:lit},x,y}=p
    const color=palette[bin.color][light?1:0]
    const quiet=!lit && (spotlight || bin.id==='unknown')
    const drive=skin.lens==='drive'
    const lead=bin.ring && (lit || (!data.chosen&&!data.filtered))
    const special=(bin.id==='equity'||skin.lens==='overview'&&bin.id==='ad') && lit
    const multiplier=lead?bin.id==='path'?1.35:1.08:quiet?0.76:drive?0.75:bin.id==='office'?.92:1
    const accent=special?2.6:lit && spotlight?1.55:!quiet && bin.count<330?0.7:0
    const radius=Math.max(1.12,size*multiplier+accent+(special&&skin.lens==='ownership'?1.4:0))
    if((fx && lit) || saved.has(row.id) || special) {
      c.globalAlpha=.25
      c.fillStyle=color
      c.beginPath();c.arc(x,y,radius+4,0,Math.PI*2);c.fill()
      if(saved.has(row.id)) {
        c.globalAlpha=1;c.strokeStyle=light?'#795300':'#ffe191';c.lineWidth=1.7
        c.beginPath();c.arc(x,y,radius+2,0,Math.PI*2);c.stroke()
      }
      last=''
    }
    const style=bin.id+(lit?'*':'')
    if(last!==style) {
      c.globalAlpha=lead?0.84:quiet?(spotlight?0.38:0.72):drive?0.6:0.99
      c.strokeStyle=lead?color:special?'#272042':outline
      c.lineWidth=lead?1.5:special?1.25:light?clamp(radius*.38,.65,1.2):clamp(radius*.32,.55,1.6)
      c.fillStyle=lead?outline:quiet && spotlight?palette.neutral[light?1:0]:color
      last=style
    }
    c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();c.stroke()
    if(special && bin.id==='equity' && ads.has(row.id)) {
      c.fillStyle=palette.hiring[light?1:0]
      c.beginPath();c.arc(x,y,radius*.52,0,Math.PI*2);c.fill()
      last=''
    }
  }
  c.globalAlpha=1
}
// Geographic label anchors only. All observations and statistics come from
// the live edition. Fallback labels work without a WebGL context or tile host.
const places:[string,Point][]=[
  ['Chicago',[-87.627,41.883]],['Naperville',[-88.148,41.765]],['Elgin',[-88.28,42.037]],
  ['Joliet',[-88.082,41.525]],['Evanston',[-87.688,42.045]],['Aurora',[-88.32,41.759]],
  ['Schaumburg',[-88.084,42.035]],['Orland Park',[-87.854,41.63]],['Oak Park',[-87.785,41.89]],
  ['Chicago Heights',[-87.635,41.51]],['Wheaton',[-88.107,41.866]],['Highland Park',[-87.8,42.185]],
  ['Bolingbrook',[-88.07,41.69]],['Gary',[-87.337,41.594]],['St. Charles',[-88.316,41.914]],
  ['Plainfield',[-88.205,41.609]],['Palatine',[-88.034,42.112]],['Tinley Park',[-87.785,41.574]],
  ['Downers Grove',[-88.01,41.794]],['Oak Lawn',[-87.747,41.714]],['Des Plaines',[-87.89,42.042]],
  ['Elmhurst',[-87.94,41.9]],['Skokie',[-87.738,42.033]],['Oswego',[-88.35,41.68]],
  ['Frankfort',[-87.848,41.5]],['Hammond',[-87.5,41.605]],['Yorkville',[-88.447,41.642]],
]
function paintNames(c:Ctx,view:Camera,size:Size,data:Inventory,pins:Pin[],day:boolean,reserved:number[][],named?:Set<string>) {
  const f=frame(view,size)
  const taken=reserved.slice()
  const used=new Set<string>()
  const small=size.width<=800
  if(view.zoom>=12.45) {
    for(const p of pins)taken.push([p.x,p.y,13,13])
    for(const h of new Set(pins.flatMap(p=>p.hub?[p.hub]:[])))taken.push([h.x,h.y,h.radius*2,h.radius*2])
  }
  function name(label:string,[x,y]:Point,big=false,offset=0,office=false) {
    if(used.has(label) || x<0 || x>size.width || y<0 || y>size.height) return
    const font=big?(small?15:19):office?12:small?11:13
    c.font=(big?'750':'650')+' '+font+'px system-ui, sans-serif'
    const w=c.measureText(label).width
    const ox=big?Math.min(w/2+7,size.width-x-w/2-6):0
    x+=ox
    if(x-w/2<3 || x+w/2>size.width-2)return
    const spacing=office?9:view.zoom<10?14:12
    const shifts=big?[-5,-21,18,34]:office?[offset,-19,23,-25]:[offset,12,-20,21]
    const shift=shifts.find(d=>y+d>=10&&y+d<=size.height-10&&!taken.some(([a,b,len,h])=>{
      if(h!=null)return Math.abs(a-x)<(len+w)/2+3 && Math.abs(b-y-d)<(font+h)/2+2
      return Math.abs(a-x)<(len+w)/2+spacing && Math.abs(b-y-d)<font+spacing
    }))
    if(shift==null)return
    y+=shift
    taken.push([x,y,w]);used.add(label)
    c.textAlign='center';c.textBaseline='middle'
    c.lineJoin='round'
    c.strokeStyle=day?'#fffffff4':'#13152bef'
    c.fillStyle=day?big?'#191835':'#323453':big?'#ffffff':'#dce1f7'
    c.lineWidth=big?4.5:3.5
    c.strokeText(label,x,y);c.fillText(label,x,y)
  }
  if(view.zoom<11) {
    const [x,y]=f.screen([-87.22,41.945])
    if(x>0 && x<size.width-78 && y>130 && y<size.height && !reserved.some(([a,b,len])=>Math.abs(a-x)<len/2+66 && Math.abs(b-y)<58)) {
      c.font='italic 16px Georgia,serif';c.textAlign='center'
      c.fillStyle=day?'#4773a5':'#8596c7';c.fillText('Lake Michigan',x,y)
    }
  }
  if(view.zoom<13) for(const [text,pos] of places) name(text,f.screen(pos),text==='Chicago',-10)
  if(view.zoom>=10 && view.zoom<13.6) for(const {region} of data.byZip.values()) {
    const anchor=center(region.zip)
    if(anchor) name(region.name.split(' / ')[0],f.screen(anchor),false,-11)
  }
  if(view.zoom>=13) for(let i=pins.length-1;i>=0;i--) {
    const {dot,x,y}=pins[i]
    if(!dot.highlight && view.zoom<14.5 || pins[i].hub&&pins[i].hub!.count>=5 || named?.has(dot.row.id)) continue
    const label=dot.row.name
    name(label.length>29?label.slice(0,28)+'…':label,[x,y],false,18,true)
  }
}
export function paint(c:Ctx,view:Camera,size:Size,areas:District[],data:Inventory,pins:Pin[],skin:Skin,saved:Set<string>,ads:Set<string>,reserved:number[][],field?:Surface,route?:CommuteResult,glass?:{xy:Point;r:number;field:Surface},named?:Set<string>) {
  const f=frame(view,size)
  c.save()
  if(glass) {
    c.beginPath()
    c.rect(0,0,size.width,size.height)
    c.arc(...glass.xy,glass.r,0,2*Math.PI)
    c.clip('evenodd')
  }
  c.save()
  boundary(c,f,view.zoom>10?1.1:.65)
  c.strokeStyle=skin.day?'#43477466':'#b3bbff63'
  // Fade the regional tint at street scale so entrances and roads remain readable.
  const strength=skin.opacity*clamp(1-(view.zoom-9.8)*.18,.14,1)
  for(const {path,color} of areas) {
    c.fillStyle=color||(skin.day?'#807dc6':'#6767bf')
    c.globalAlpha=color?strength:skin.day?0.045:0.1
    c.fill(path,'evenodd')
    c.globalAlpha=1
    if(skin.boundaries || skin.shade==='none' || color)c.stroke(path)
  }
  c.restore()
  if(field && (skin.shade==='flow'||isLayer(skin.shade)))drawSurface(c,view,size,field,skin.day,strength)
  if(skin.shade==='heat') drawHeat(c,pins,size,strength,view.zoom,skin.day)
  c.restore()
  if(glass) {
    c.save()
    c.beginPath()
    c.arc(...glass.xy,glass.r,0,2*Math.PI)
    c.clip()
    drawSurface(c,view,size,glass.field,skin.day,.88)
    c.restore()
  }
  const boxes=reserved.slice()
  for(const p of pins)if(p.dot.highlight && (p.dot.bin.id==='equity' || ads.has(p.dot.row.id)))boxes.push([p.x,p.y,11,11])
  paintDots(c,pins,view,skin,data,saved,ads)
  const bubbles=drawBubbles(c,view,size,data,skin.bubbles,boxes,skin.day,pins)
  if(skin.labels) paintNames(c,view,size,data,pins,skin.day,boxes,named)
  if(route) {
    c.lineCap='round';c.lineJoin='round'
    for(const [idx,leg] of [route.morning,route.evening].entries()) {
      c.beginPath()
      leg.geometry.coordinates.forEach((p,i)=>{
        const [x,y]=f.screen(p)
        if(i) c.lineTo(x,y)
        else c.moveTo(x,y)
      })
      c.lineWidth=7;c.strokeStyle=skin.day?'#ffffff':'#0a1828';c.stroke()
      c.lineWidth=4;c.strokeStyle=skin.day?(idx?'#cb5a05':'#5045dc'):(idx?'#ffbc6d':'#a89dff')
      c.stroke()
      c.setLineDash(idx?[]:[5,9])
    }
  }
  return bubbles
}

/** Study boundaries live on the small highlight pass. Dragging an origin
 * never rebuilds the map's regional contour texture or the office canvas. */
export function paintStudy(c:Ctx,view:Camera,size:Size,shape:Area,day:boolean,anchor=false) {
  const f=frame(view,size)
  const color=anchor?(day?'#af1765':'#ff97ce'):(day?'#3927c8':'#dad2ff')
  c.save()
  c.beginPath()
  const polys=shape.type==='MultiPolygon'?shape.coordinates:[shape.coordinates]
  for(const poly of polys) for(const ring of poly) {
    for(let i=0;i<ring.length;i++) {
      const p=f.screen(ring[i])
      if(i)c.lineTo(...p)
      else c.moveTo(...p)
    }
    c.closePath()
  }
  c.fillStyle=color+'12'
  c.fill('evenodd')
  c.lineJoin='round'
  c.strokeStyle=day?'#ffffffc9':'#110d33c9'
  c.lineWidth=4.5
  c.stroke()
  c.lineWidth=2
  c.strokeStyle=color
  if(anchor)c.setLineDash([7,4])
  c.stroke()
  c.restore()
}
