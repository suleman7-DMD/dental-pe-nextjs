'use client'

import {useEffect, useRef, useState} from 'react'
import {center, circleShape} from '@/lib/opportunities/geography'
import {areaColor, type MapData} from '@/lib/opportunities/colors'
import type {Search} from '@/lib/opportunities/recommend'
import {containsPoint, type Area} from '@/lib/maps/catchment'
import {placeTag, type Box} from '@/lib/opportunities/map-layers'
import type {Match} from '@/lib/jobs/board'
import {useFinder} from './context'

interface Props {
  data:MapData
  search:Search
  supply:boolean
  select:(zip:string)=>void
  click:(ids:string[])=>void
  offline:boolean
  active:string
  home:string
  featured?:Match
}
type Shapes = GeoJSON.FeatureCollection<Area,{zip:string}>

// First paint while the street style loads, plus a usable local renderer for
// browsers without WebGL. No external tile dependency for the recommendations.
export function RegionalPreview({data, search, supply, select, click, offline,active,home,featured}:Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const {open}=useFinder()
  const [shapes,setShapes] = useState<Shapes>()
  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/chicago-zctas-2020.geojson',{signal:controller.signal}).then(r => r.json()).then(setShapes).catch(()=>{})
    return () => controller.abort()
  },[])
  useEffect(() => {
    const el=ref.current
    if (!el) return
    const g=el.getContext('2d')
    if (!g) return
    let action: (event:MouseEvent) => void = () => {}
    function render() {
      if (!el || !g) return
      const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(2,devicePixelRatio || 1)
      el.width=w*dpr;el.height=h*dpr
      g.scale(dpr,dpr)
      const detail = search.byZip.get(active)
      const bounds = [...(detail?.market.bounds || [-88.65,41.23,-87.46,42.32])]
      const circle = supply && detail?.radius ? circleShape(active).features[0].geometry.coordinates[0] : []
      for (const [x,y] of circle) {
        bounds[0]=Math.min(x,bounds[0]);bounds[1]=Math.min(y,bounds[1])
        bounds[2]=Math.max(x,bounds[2]);bounds[3]=Math.max(y,bounds[3])
      }
      const base=center(home)
      const compact=h<310
      const focal=compact && !detail ? search.picks.flatMap(r=>center(r.zip) ? [center(r.zip)!] : []) : []
      if (focal.length && base) focal.push(base)
      if (focal.length && featured?.fit.row.point) focal.push(featured.fit.row.point)
      // Use the same three centers, padding and maximum zoom as the
      // interactive phone map so the first paint already explains the list.
      if (focal.length) {
        const lon=focal.map(p=>p[0]),lat=focal.map(p=>p[1])
        bounds.splice(0,4,Math.min(...lon),Math.min(...lat),Math.max(...lon),Math.max(...lat))
      }
      const k=focal.length ? Math.min(512*2**8.65/360, Math.max(1,w-76)/(bounds[2]-bounds[0]),
        Math.max(1,h-53)*.74/(bounds[3]-bounds[1])) :
        Math.min(w/(bounds[2]-bounds[0]), h*.74/(bounds[3]-bounds[1]))*.9
      const origin=[(bounds[2]+bounds[0])/2+(focal.length ? 10/k : 0),(bounds[3]+bounds[1])/2]
      const xy = ([lon,lat]:number[]) => ({x:w/2+(lon-origin[0])*k,y:h/2-(lat-origin[1])*k/.74})
      g.fillStyle='#e6efef';g.fillRect(0,0,w,h)
      const polygons=shapes?.features.filter(f => search.byZip.has(f.properties.zip)) || []
      for (const f of polygons) {
        const a=search.byZip.get(f.properties.zip)!
        const draw=f.geometry.type==='Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
        g.beginPath()
        for (const poly of draw) for (const ring of poly) for (const [i,pos] of ring.entries()) {
          const {x,y}=xy(pos)
          if (i===0) g.moveTo(x,y); else g.lineTo(x,y)
        }
        g.fillStyle=supply?areaColor(a):active===a.zip?'#b7dad4':'#faf9f3'
        g.strokeStyle='#ced9d9';g.lineWidth=.7;g.fill('evenodd');g.stroke()
      }
      if (circle.length) {
        g.beginPath()
        for (const pos of circle) {
          const {x,y}=xy(pos)
          g.lineTo(x,y)
        }
        g.setLineDash([6,4]);g.strokeStyle='#2e2862';g.lineWidth=2;g.stroke();g.setLineDash([])
      }
      const pins=[...data.dots.features].sort((a,b) => a.properties!.rank-b.properties!.rank).map(f => ({...xy(f.geometry.coordinates),p:f.properties!}))
      for (const {x,y,p} of pins) {
        g.beginPath()
        g.arc(x,y,p.hot?5:p.quiet?1.35:2.6,0,Math.PI*2)
        g.fillStyle=p.ring?'white':p.color;g.fill();g.strokeStyle=p.ring?p.color:'white';g.lineWidth=p.ring?1.6:.5;g.stroke()
      }
      const used:Box[]=[{left:w-50,top:0,width:50,height:46}]
      const control=el.closest('.of-map')?.querySelector<HTMLElement>('.jc-map-action')
      if(control?.offsetWidth) used.push({left:control.offsetLeft,top:0,width:control.offsetWidth+8,height:control.offsetTop+control.offsetHeight+6})
      const labels:{zip:string;b:Box;spot?:boolean}[] = []
      if (base) {
        const {x,y}=xy(base)
        g.beginPath();g.arc(x,y,6,0,2*Math.PI);g.fillStyle='#604797';g.fill()
        g.strokeStyle='white';g.lineWidth=2;g.stroke()
        used.push({left:x-5,top:y-5,width:10,height:10})
      }
      const areas=detail?[detail]:search.picks.length?search.picks:search.unranked
      const tags=areas.map((r,i)=>({anchor:center(r.zip),zip:r.zip,spot:false,
        label:(detail || !search.picks.length?'':i+1+'  ')+r.name.split(' / ')[0]}))
      if(featured?.fit.row.point) tags.unshift({anchor:featured.fit.row.point,zip:featured.fit.row.zip,
        label:featured.office.city || featured.fit.row.zip,spot:true})
      for (const {anchor,label,zip,spot} of tags) {
        if (!anchor) continue
        const point=xy(anchor)
        g.font='bold 12px system-ui'
        const width=g.measureText(label).width+18
        const b=placeTag(point,{width,height:29},{left:8,top:compact?6:14,width:w-16,height:h-(compact?18:40)},used,compact)
        if (!b) continue
        used.push(b)
        g.beginPath();g.moveTo(point.x,point.y);g.lineTo(b.left+width/2,b.top+b.height/2)
        g.strokeStyle='#065b53';g.lineWidth=2;g.stroke()
        g.beginPath();g.roundRect(b.left,b.top,width,b.height,14)
        g.fillStyle=spot?'#ffdc8b':'#065b53';g.fill()
        if(spot) g.stroke()
        g.fillStyle=spot?'#143b42':'white';g.fillText(label,b.left+9,b.top+19)
        labels.push({zip,b,spot})
      }
      action=(event:MouseEvent)=>{
        const box=el.getBoundingClientRect()
        const x=event.clientX-box.left,y=event.clientY-box.top
        const a=labels.find(({b})=>x>=b.left && x<b.left+b.width && y>=b.top && y<b.top+b.height)
        if (a?.spot && featured) {open(featured.ad.office,featured.ad.id);return}
        if (a) {select(a.zip);return}
        const hits=pins.filter(pin => Math.hypot(pin.x-x,pin.y-y)<5)
        if (hits.length) {click(hits.reverse().map(pin=>pin.p.id));return}
        const found=polygons.find(f => containsPoint(f.geometry,origin[0]+(x-w/2)/k,origin[1]-(y-h/2)*.74/k))
        if (found) select(found.properties.zip)
      }
    }
    const pick=(e:MouseEvent)=>action(e)
    const observer=new ResizeObserver(render)
    observer.observe(el)
    el.addEventListener('click',pick)
    render()
    return () => {observer.disconnect();el.removeEventListener('click',pick)}
  },[data,shapes,supply,search,select,click,active,home,featured,open])
  return <><canvas ref={ref} className="of-regional" aria-label="Regional office map"/>
    {offline && <p className="of-reduced">Local ZIP map · Census Bureau</p>}</>
}
