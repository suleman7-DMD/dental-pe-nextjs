import type {StyleSpecification} from 'maplibre-gl'
import type {CommuteResult} from '../maps/commute'
import {pointTest,type Area} from '../maps/catchment'
import {center,circleShape} from '../opportunities/geography'
import {areaPaint,palette,type Dot,type Inventory,type Lens,type Point,type Reference,type Shade} from './model'
import {clamp,frame,world,type Camera,type Pin,type Size} from './viewport'

export type Shapes=GeoJSON.FeatureCollection<Area,{zip:string}>
export type Outline={zip:string;path:Path2D;test:(lon:number,lat:number)=>boolean}
export type Skin={day:boolean;opacity:number;shade:Shade;lens:Lens;labels:boolean}
export type District=Outline & {color?:string}
type Ctx=CanvasRenderingContext2D
// Offset world paths near Chicago to keep sub-pixel precision at street zoom.
const origin=world([-88,42])
export function outlines(data:Shapes):Outline[] {
  return data.features.map(f=>{
    const path=new Path2D()
    const poly=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates
    for(const rings of poly) for(const ring of rings) {
      for(const [i,p] of ring.entries()) {
        const [x,y]=world(p)
        if(!i) path.moveTo(x-origin[0],y-origin[1])
        else path.lineTo(x-origin[0],y-origin[1])
      }
      path.closePath()
    }
    return {zip:f.properties.zip,path,test:pointTest(f.geometry)}
  })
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
    if(day) continue
    if(layer.type==='background') layer.paint={'background-color':'#152832'}
    if(layer.type==='fill') {
      const color=/water/.test(layer.id)?'#0a1b2c':/park|wood|grass/.test(layer.id)?'#18352f':
        /building/.test(layer.id)?'#304654':/sand/.test(layer.id)?'#26383c':'#1a2e39'
      layer.paint={...layer.paint,'fill-color':color,'fill-outline-color':color}
    }
    if(layer.type==='line') {
      const color=/water/.test(layer.id)?'#0a1b2c':/boundary/.test(layer.id)?'#53606a':/casing/.test(layer.id)?'#172831':
        /motorway/.test(layer.id)?'#465960':'#314450'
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
function boundary(c:Ctx,f:ReturnType<typeof frame>) {
  const [x,y]=f.project(origin)
  c.translate(x,y)
  c.scale(f.s,f.s)
  c.lineJoin='round'
}
export function highlight(c:Ctx,view:Camera,size:Size,area:District|undefined,zipColor:string,pin?:Pin,site?:Dot[],showRing=false) {
  const f=frame(view,size)
  if(area) {
    c.save()
    boundary(c,f)
    c.strokeStyle=zipColor
    c.fillStyle=zipColor+'19'
    c.lineWidth=1.8/f.s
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
function paintDots(c:Ctx,pins:Pin[],view:Camera,skin:Skin,data:Inventory,saved:Set<string>) {
  const size=dotSize(view.zoom)
  const light=skin.day
  const spotlight=!!data.chosen || skin.lens==='hiring' || skin.lens==='compare'
  const outline=light?'#fbfdfd':'#051522'
  const fx=spotlight && data.lit<400
  let last=''
  for(const p of pins) {
    const {dot:{row,bin,highlight:lit},x,y}=p
    const color=palette[bin.color][light?1:0]
    const quiet=!lit && (spotlight || bin.id==='unknown')
    const drive=skin.lens==='drive'
    const lead=bin.ring && !data.chosen
    const multiplier=lead?1.08:quiet?0.76:drive?0.75:1
    const accent=lit && spotlight?1.55:!quiet && bin.count<330?0.7:0
    const radius=Math.max(1.15,size*multiplier+accent)
    if(p.origin) {
      c.globalAlpha=.95
      c.strokeStyle=color;c.lineWidth=1
      c.beginPath();c.moveTo(...p.origin);c.lineTo(x,y);c.stroke()
      last=''
    }
    if((fx && lit) || saved.has(row.id)) {
      c.globalAlpha=.25
      c.fillStyle=color
      c.beginPath();c.arc(x,y,radius+4,0,Math.PI*2);c.fill()
      if(saved.has(row.id)) {
        c.globalAlpha=1;c.strokeStyle=light?'#643c01':'#ffe191';c.lineWidth=1.7
        c.beginPath();c.arc(x,y,radius+2,0,Math.PI*2);c.stroke()
      }
      last=''
    }
    if(last!==bin.id) {
      c.globalAlpha=lead?0.84:quiet?(spotlight?0.29:0.68):drive?0.65:0.99
      c.strokeStyle=bin.ring?color:outline
      c.lineWidth=bin.ring?1.5:light?1:clamp(radius*.29,.55,1.6)
      c.fillStyle=bin.ring?outline:quiet && spotlight?palette.neutral[light?1:0]:color
      last=bin.id
    }
    c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();c.stroke()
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
function paintNames(c:Ctx,view:Camera,size:Size,data:Inventory,pins:Pin[],day:boolean) {
  const f=frame(view,size)
  const taken:number[][]=[]
  const used=new Set<string>()
  const small=size.width<=800
  function name(label:string,[x,y]:Point,big=false,offset=0,office=false) {
    if(used.has(label) || x<0 || x>size.width || y<0 || y>size.height) return
    const font=big?(small?14:17):office?12:small?10.5:12.5
    c.font=(big?'750':'650')+' '+font+'px system-ui, sans-serif'
    const w=c.measureText(label).width
    const ox=big?Math.min(w/2+7,size.width-x-w/2-6):0,oy=big?-5:offset
    x+=ox;y+=oy
    if(x-w/2<3 || x+w/2>size.width-2 || y<10 || y>size.height-10)return
    const spacing=office?9:view.zoom<10?16:12
    if(taken.some(([a,b,len])=>Math.abs(a-x)<(len+w)/2+spacing && Math.abs(y-b)<font+spacing))return
    taken.push([x,y,w]);used.add(label)
    c.textAlign='center';c.textBaseline='middle'
    c.lineJoin='round'
    c.strokeStyle=day?'#ffffffec':'#0a1b29ef'
    c.fillStyle=day?big?'#142d3b':'#354c59':big?'#f3ffff':'#c1d1da'
    c.lineWidth=big?4.5:3.5
    c.strokeText(label,x,y);c.fillText(label,x,y)
  }
  if(view.zoom<11) {
    const [x,y]=f.screen([-87.37,42.05])
    if(x>0 && x<size.width-405 && y>0 && y<size.height) {
      c.font='italic 15px Georgia,serif';c.textAlign='center'
      c.fillStyle=day?'#3c718d':'#759cb6';c.fillText('Lake Michigan',x,y)
    }
  }
  if(view.zoom<13) for(const [text,pos] of places) name(text,f.screen(pos),text==='Chicago',-10)
  if(view.zoom>=10 && view.zoom<13.6) for(const {region} of data.byZip.values()) {
    const anchor=center(region.zip)
    if(anchor) name(region.name.split(' / ')[0],f.screen(anchor),false,-11)
  }
  if(view.zoom>=13) for(let i=pins.length-1;i>=0;i--) {
    const {dot,x,y}=pins[i]
    if(!dot.highlight && view.zoom<14.5) continue
    const label=dot.row.name
    name(label.length>29?label.slice(0,28)+'…':label,[x,y],false,18,true)
  }
}
export function paint(c:Ctx,view:Camera,size:Size,areas:District[],data:Inventory,pins:Pin[],skin:Skin,saved:Set<string>,route?:CommuteResult) {
  const f=frame(view,size)
  c.save()
  boundary(c,f)
  c.lineWidth=(view.zoom>10?1.1:.65)/f.s
  c.strokeStyle=skin.day?'#53778753':'#90b5c34a'
  for(const {path,color} of areas) {
    c.fillStyle=color|| (skin.day?'#2a917d':'#368582')
    c.globalAlpha=color?skin.opacity:skin.day?0.04:0.12
    c.fill(path,'evenodd')
    c.globalAlpha=1
    c.stroke(path)
  }
  c.restore()
  if(skin.shade==='heat') drawHeat(c,pins,size,skin.opacity,view.zoom,skin.day)
  paintDots(c,pins,view,skin,data,saved)
  if(skin.labels) paintNames(c,view,size,data,pins,skin.day)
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
      c.lineWidth=4;c.strokeStyle=skin.day?(idx?'#af5234':'#006e65'):(idx?'#ffbc6d':'#43eccc')
      c.stroke()
      c.setLineDash(idx?[]:[5,9])
    }
  }
}
