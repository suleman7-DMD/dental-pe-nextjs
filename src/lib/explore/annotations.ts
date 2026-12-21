import {center} from '../opportunities/geography'
import type {Inventory,Point} from './model'
import type {Story} from './insights'
import {compact} from './insights'
import {clamp,frame,type Camera,type Size,type Pin} from './viewport'
import {reliableIncome} from './model'

export const bubbleLabels={none:'Off',population:'Residents',offices:'Office count',ratio:'Residents per office',income:'Household income',ads:'Offices with ads'}
export type Bubble=keyof typeof bubbleLabels
export type Badge={zip:string;x:number;y:number;size:number;label:string}
export function bubbleAt(badges:Badge[],[x,y]:Point) {
  return badges.find(b=>Math.hypot(x-b.x,y-b.y)<=b.size)
}
type Annotation={story:Story;x:number;y:number;w:number;h:number;pin:Point;left:boolean}
export function placeStories(items:Story[],view:Camera,size:Size,pins:Pin[]):Annotation[] {
  const f=frame(view,size)
  const {width,height}=size
  const cardWidth=width<1060?167:width<1170?186:221,cardHeight=width<1060?64:76
  const [chiX,chiY]=f.screen([-87.627,41.883])
  const limit=width<960?2:height<560?3:4
  const list:Annotation[]=[]
  if(width<=800||height<410 ||view.zoom>=10.65)return list
  for(const story of items) {
    if(list.length>=limit)break
    const anchor=center(story.area.zip)
    if(!anchor)continue
    const pin=f.screen(anchor),[px,py]=pin
    if(px<50||py<40||px>width-65||py>height-85)continue
    const left=px<width*.51
    const d=left?-1:1
    // Try to land text in negative space, avoiding the point cloud, other
    // notes, the map controls and the region summary. Lines stay anchored.
    let best:Annotation|undefined,score=Infinity
    for(const lift of [-46,48,-80,82,0,-115,114,145,-144]) {
      for(let shift=74;shift<=Math.min(width*.32,465);shift+=20) {
        const x=px+d*shift-(left?cardWidth:0)
        if(x<16 || x+cardWidth>width-20)continue
        const top=x<283?251:x+cardWidth>width-283?146:72
        const end=height-(x<259?(width<=975?265:202):91)-cardHeight
        if(end<top)continue
        const y=clamp(py+lift-cardHeight/2,top,end)
        if(x<chiX+100 && x+cardWidth>chiX-8 && y<chiY+25 && y+cardHeight>chiY-31)continue
        if(list.some(a=>Math.abs(x-a.x)<cardWidth+20&&Math.abs(y-a.y)<cardHeight+14))continue
        const centerY=y+cardHeight/2
        const cost=shift*.12+Math.abs(Math.abs(lift)-42)*.47+Math.abs(y+cardHeight/2-py-lift)
        if(cost>=score || pins.some(p=>p.x>=x-10&&p.x<=x+cardWidth+10&&Math.abs(p.y-centerY)<cardHeight*.5+10))continue
        if(cost<score){score=cost;best={story,x,y,w:cardWidth,h:cardHeight,pin,left}}
      }
    }
    if(best && score<175)list.push(best)
  }
  return list
}
export function drawBubbles(c:CanvasRenderingContext2D,view:Camera,size:Size,data:Inventory,metric:Bubble,reserved:number[][],day:boolean,pins:Pin[]) {
  const badges:Badge[]=[]
  if(metric==='none')return badges
  const f=frame(view,size)
  const items=Array.from(data.byZip.values()).flatMap(({region:r,ads})=>{
    const anchor=center(r.zip)
    if(!anchor||r.market.postal)return []
    const m=r.market
    const n=metric==='offices'?m.offices:metric==='ads'?ads:metric==='ratio'?r.gap?undefined:m.residents:metric==='income'?reliableIncome(r):m.population
    if(!n)return []
    const label=(metric==='income'?'$':'')+compact(n)+(metric==='income'&&m.incomeAbove?'+':'')
    const [x,y]=f.screen(anchor)
    return [{zip:r.zip,n,label,x,y}]
  }).sort((a,b)=>b.n-a.n)
  const largest=items[0]?.n
  if(!largest)return badges
  c.save()
  c.textAlign='center';c.textBaseline='middle'
  const max=size.width<600?7:17
  let shown=0
  // Keep tap targets visible. A short stem can place the number beside a
  // dense group. When no nearby space remains, wait until the next zoom.
  const clearance=clamp(3+(view.zoom-8)*.7,3,9)
  const candidates:Point[]=[[0,0]]
  for(const dist of [1.35,2.1,3,4.2])for(let k=0;k<12;k++) {
    const a=k*Math.PI/6
    candidates.push([dist*Math.cos(a),dist*Math.sin(a)])
  }
  for(const {n,label,x:cx,y:cy,zip} of items) {
    if(shown>=max)break
    if(cx<0 || cy<0 || cx>=size.width || cy>=size.height)continue
    const r=clamp(Math.sqrt(n/largest)*21,12,21)
    c.font='bold '+(size.width<=600?10:11)+'px system-ui,sans-serif'
    const w=Math.max(c.measureText(label).width/2+4,r)
    const pos=candidates.find(([i,j])=>{
      const x=cx+i*w,y=cy+j*w
      const phone=size.width<=800
      if(x<w+8 || x>size.width-w-(phone?46:22) || y<w+20 || y>size.height-w-(phone?148:81) ||
        x<255 && (y<(phone?145:210) || y>size.height-(phone?148:205)) || x>size.width-250 && y<145)return false
      if(reserved.some(([a,b,len])=>Math.abs(a-x)<len/2+w+16&&Math.abs(b-y)<w+32))return false
      return !pins.some(p=>Math.abs(p.x-x)<w+12 && Math.abs(p.y-y)<w+12 &&
        (p.x-x)**2+(p.y-y)**2<(w+clearance+(p.dot.bin.id==='equity'||p.dot.bin.id==='ad'?3:0))**2)
    })
    if(!pos)continue
    const x=cx+pos[0]*w,y=cy+pos[1]*w
    badges.push({zip,x,y,size:w,label})
    shown++;reserved.push([x,y,w*2])
    if(cx!==x||cy!==y) {
      c.strokeStyle=day?'#302d68aa':'#f7f3ffc9';c.lineWidth=1.3
      c.beginPath();c.moveTo(cx,cy);c.lineTo(x,y);c.stroke()
      c.beginPath();c.arc(cx,cy,4,0,Math.PI*2);c.stroke()
    }
    c.strokeStyle=day?'#ffffff':'#13102f'
    c.lineWidth=1.6
    c.fillStyle=day?'#282353df':'#f2f2ffef'
    c.beginPath();c.arc(x,y,w,0,Math.PI*2);c.fill();c.stroke()
    c.fillStyle=day?'#ffffff':'#1d2045'
    c.fillText(label,x,y)
  }
  c.restore()
  return badges
}
