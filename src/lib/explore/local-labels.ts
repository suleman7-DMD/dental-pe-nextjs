import {building,normalize} from '../directory/explore'
import {estimated} from '../directory/edition'
import {number} from '../directory/markets'
import {distanceMiles} from '../opportunities/geography'
import {atOffice} from './assessment'
import type {Stop} from './discovery'
import type {Dot,Point,Shade} from './model'
import type {Pocket,Neighborhoods} from './pockets'
import type {Site} from './study'
import {clamp,frame,tourBox,type Camera,type Pin,type Size} from './viewport'

export type AddressGroup={name:string;dots:Dot[];at:Dot;type:'street'|'building'}
export function baseAddress(d:Dot) {
  return (d.row.office.address??'').split(/#|\b(?:suite|ste|unit|floor|fl|apt|room|rm)\b/i)[0].replace(/[,. ]+$/,'')
}
function streetKey(d:Dot) {
  const a=normalize(baseAddress(d))
  const street=a.replace(/^\d+(?:[a-z]\d+)?\s+(?:[nsew]\s+)?/,'')
  return a!==street&&street.length>3&&/[a-z]/.test(street)?street:''
}
const title=(s:string)=>s.replace(/\b[a-z]/g,m=>m.toUpperCase())
const closest=(dots:Dot[])=>{
  const center:Point=[0,0]
  for(const {point} of dots) {center[0]+=point[0]/dots.length;center[1]+=point[1]/dots.length}
  return dots.reduce((a,b)=>distanceMiles(a.point,center)<distanceMiles(b.point,center)?a:b)
}
/** Address-based groupings. No road shape, landlord or affiliation is
 * inferred. A street must have three distinct premises. Require nearby
 * pins too, so e.g. every Main Street in Chicagoland never joins up. */
export function groupAddresses(dots:Dot[]) {
  const premises=new Map<string,Dot[]>(),streets=new Map<string,Dot[]>()
  const together=new Map<string,AddressGroup>(),along=new Map<string,AddressGroup>()
  const sites:AddressGroup[]=[],clusters:AddressGroup[]=[]
  for(const d of dots) {
    if(!/^\d/.test(baseAddress(d))||estimated(d.row.office))continue
    const key=building(d.row.office),street=streetKey(d)
    if(!premises.has(key))premises.set(key,[])
    premises.get(key)!.push(d)
    if(!street)continue
    if(!streets.has(street))streets.set(street,[])
    streets.get(street)!.push(d)
  }
  for(const batch of premises.values()) {
    if(batch.length<2||batch.some(d=>distanceMiles(d.point,batch[0].point)>.1))continue
    const at=closest(batch)
    const group:AddressGroup={name:baseAddress(at),dots:batch,at,type:'building'}
    for(const d of batch)together.set(d.row.id,group)
    sites.push(group)
  }
  for(const [street,list] of streets) {
    if(list.length<4)continue
    const candidates=list.map(d=>list.filter(p=>distanceMiles(d.point,p.point)<=.75))
    candidates.sort((a,b)=>b.length-a.length)
    for(const batch of candidates) {
      if(batch.length<4)break
      const pack=batch.filter(d=>!along.has(d.row.id))
      if(pack.length<4||new Set(pack.map(d=>building(d.row.office))).size<3)continue
      const group:AddressGroup={name:title(street),at:closest(pack),dots:pack,type:'street'}
      for(const d of pack)along.set(d.row.id,group)
      clusters.push(group)
    }
  }
  return {sites,clusters,together,along}
}
export type Addresses=ReturnType<typeof groupAddresses>

type Note={id:string;point:Point;label:string;caption:string;priority:number;group?:AddressGroup;site?:Site;office?:Dot}
export type Placed=Note&{x:number;y:number;w:number;h:number;px:number;py:number}
function localRead(s:Pocket,shade:Shade) {
  if(shade==='localWork')return s.resident>=1000&&s.work>=1000?'Job ratio · '+(s.work/s.resident).toFixed(2)+'×':'Limited jobs data'
  if(shade==='localKids'||shade==='under18')return s.kids.toFixed(1)+'% under 18'
  if(shade==='localHomes'||shade==='newHomes')return s.built.toFixed(1)+'% newer homes'
  if(shade==='localDensity'||shade==='density')return number(Math.round(s.population/(Math.PI*9)))+' / mi²'
  return '$'+Math.round(s.income/1000)+'k'+(s.income===200000?'+':'')+' HH income'
}
// Priority is solely for distributing a few informative labels. It is never
// presented as a site recommendation or an opportunity score.
export function notablePlaces(data:Neighborhoods) {
  const {pay,mid}=data
  if(!pay||!mid)return []
  const score=(s:Pocket)=>Math.abs(Math.log(s.ratio!/mid))+.8*Math.abs(Math.log(s.income/pay))
  return data.samples.filter(s=>s.ratio&&s.income>0&&s.inner>=1200&&s.margin<s.population*.15)
    .map(s=>({s,priority:score(s)})).sort((a,b)=>b.priority-a.priority)
}

export function localLabels(view:Camera,size:Size,pins:Pin[],shade:Shade,samples:ReturnType<typeof notablePlaces>,
  groups:Addresses,ads:Set<string>,inGuide:boolean) {
  const {width:w,height:h}=size,z=view.zoom
  const placed:Placed[]=[]
  const small=w<=800
  if(z<10.65||h<365||small&&inGuide)return placed
  const f=frame(view,size)
  const width=small?132:155,height=small?40:44
  const max=small?2:Math.max(2,Math.min(6,Math.floor(w*h/230000)))
  const right=w-(inGuide?390:small?54:22)
  const bottom=h-(small?144:98)
  const hubs=new Set(pins.flatMap(p=>p.hub?[p.hub]:[]))
  const avoids=(x:number,y:number)=>{
    if(x<14||x+width>right||y<15||y+height>bottom)return true
    if(x<(small?208:276)&&(y<(small?142:186)||y+height>h-215))return true
    if(x+width>w-344&&y<148)return true
    if(placed.some(p=>Math.abs(p.x-x)<width+16&&Math.abs(p.y-y)<height+22))return true
    for(const hub of hubs)if(Math.abs(hub.x-x-width/2)<hub.radius+width/2+4&&Math.abs(hub.y-y-height/2)<hub.radius+height/2+4)return true
    return pins.some(p=>p.x>=x-7&&p.x<=x+width+7&&p.y>=y-6&&p.y<=y+height+6)
  }
  const notes:Note[]=[]
  function inside([x,y]:Point) {return x>9&&x<right&&y>12&&y<bottom+10}
  if(z<12.45) {
    for(const {s,priority} of samples) {
      if(!inside(f.screen(s.point)))continue
      notes.push({id:'local-'+s.id,point:s.point,priority,site:{point:s.point,zip:s.zip},
        label:localRead(s,shade),caption:'3 mi · '+number(s.ratio!)+' / office'})
      if(notes.length>=160)break
    }
  } else {
    const batches=z<13.9?groups.clusters:groups.sites
    for(const group of batches) {
      if(!inside(f.screen(group.at.point)))continue
      const n=group.dots.length
      notes.push({id:group.at.row.id,group,priority:n,point:group.at.point,label:group.name,
        caption:n+(group.type==='street'?' offices nearby':' at this address')})
    }
    if(z>=13.9)for(const {dot} of pins) {
      const {row}=dot
      if(groups.together.has(row.id))continue
      const caption=ads.has(row.id)?'Checked job ad':atOffice(row,'partnership_path')?'Equity mentioned':
        atOffice(row,'mentorship')?'Mentoring':row.names>1?row.names+' roster names':
        atOffice(row,'dso')?'DSO support':atOffice(row,'independent')?'Independent':row.shared>1?'Shared website':''
      if(!caption)continue
      notes.push({id:row.id,priority:ads.has(row.id)?3:1,point:dot.point,office:dot,label:row.name,caption})
    }
    notes.sort((a,b)=>b.priority-a.priority)
  }
  for(const n of notes) {
    if(placed.length>=max)break
    const [px,py]=f.screen(n.point)
    if(!inside([px,py])||placed.some(p=>Math.hypot(p.px-px,p.py-py)<(small?111:z<12.45?220:126)))continue
    const choices=[[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,1],[-1,-1],[1,1]]
    if(n.group)choices.push([0,2],[0,-2],[1.6,0],[-1.6,0],[0,3.2],[0,-3.2],[1.3,2],[-1.3,2],[1.3,-2],[-1.3,-2],[0,4.4])
    for(const [dx,dy] of choices) {
      const x=Math.round(clamp(px-width/2+dx*(width/2+15),14,right-width)),y=Math.round(py-height/2+dy*(height/2+17))
      if(avoids(x,y))continue
      placed.push({...n,x,y,px,py,w:width,h:height})
      break
    }
  }
  return placed
}

/** Separate overlapping numbered stops, retaining their true anchor. */
export function numberedStops(stops:Stop[],view:Camera,size:Size) {
  const f=frame(view,size),box=tourBox(size)
  const placed:{t:Stop;x:number;y:number;px:number;py:number;i:number}[]=[]
  for(const [i,t] of stops.entries()) {
    const [px,py]=f.screen(t.site.point)
    if(px<8||py<9||px>size.width-8||py>size.height-8)continue
    let x=px,y=py
    const ok=(a:number,b:number)=>placed.every(p=>Math.hypot(p.x-a,p.y-b)>=34)
    if(!ok(x,y)) {
      outer:for(const distance of [35,49,68,84,106])for(let j=0;j<16;j++) {
        const a=clamp(px+Math.cos(j*Math.PI/8)*distance,box.left-6,box.right+6)
        const b=clamp(py+Math.sin(j*Math.PI/8)*distance,box.top-6,box.bottom+6)
        if(ok(a,b)){x=a;y=b;break outer}
      }
    }
    placed.push({t,i,x,y,px,py})
  }
  return placed
}
