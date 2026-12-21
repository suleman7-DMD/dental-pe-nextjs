'use client'

import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode,type PointerEvent as Pointer} from 'react'
import {useQuery,type QueryClient} from '@tanstack/react-query'
import {ArrowUpRight,BriefcaseBusiness,Crosshair,Building2,Compass,Home,KeyRound,LocateFixed,Maximize,Minimize,Minus,Moon,Plus,ScanLine,SearchCheck,Sun,TrendingUp,Waypoints} from 'lucide-react'
import type {Map as MapLibre} from 'maplibre-gl'
import {loadBasemap} from '@/lib/maps/basemap'
import type {CommuteResult} from '@/lib/maps/commute'
import {both,type Within} from '@/lib/explore/reach'
import type {End,Trip} from '@/lib/explore/drive'
import {baseStyle,districts,highlight,localLand,outlines,paint,paintLand,paintStudy,surface,type Shapes,type Skin} from '@/lib/explore/paint'
import {clamp,fit,frame,hit,inFrame,midpoint,prepare,slide,tourBox,visibleBox,visiblePins,type Camera,type Size} from '@/lib/explore/viewport'
import {palette,type Dot,type Inventory,type Point,type Reference,type sharedSites} from '@/lib/explore/model'
import type {Visit} from '@/lib/explore/notebook'
import type {Stop} from '@/lib/explore/discovery'
import {localLabels,notablePlaces,numberedStops,type Addresses,type AddressGroup} from '@/lib/explore/local-labels'
import {tone} from './tours'
import {Magnifier,limitGlass} from './magnifier'
import {geographyQuery} from './use-study'
import {isLayer,type PocketLayer} from '@/lib/explore/layers'
import type {Neighborhoods} from '@/lib/explore/pockets'
import type {MarketEngine} from '@/lib/explore/study'
import {buildSurface,getGrid,pocketSurface,sampleRatios} from '@/lib/explore/field'
import {bubbleAt,bubbleLabels,placeStories,type Badge} from '@/lib/explore/annotations'
import {shortName,type Story} from '@/lib/explore/insights'
import type {Area} from '@/lib/maps/catchment'
import type {Site} from '@/lib/explore/study'
import {validPoint} from '@/lib/explore/footprint'
import type {Region} from '@/lib/opportunities/recommend'
import {useFinder} from '../opportunities/context'

export type Jump={points?:Point[];zoom?:number;drive?:boolean;overview?:boolean;restore?:boolean;tour?:boolean}
type Props={
  brief:(visible:Dot[])=>ReactNode
  inventory:Inventory;skin:Skin;bench:Reference;saved:Set<string>
  current:string;selected:string;locked:boolean;radius:boolean;panel:boolean
  jump:Jump;hover:(zip:string,point?:Point,id?:string)=>void;pick:(zip:string,ids:string[],point?:Point)=>void
  addresses:Addresses;group:(g:AddressGroup)=>void;office:(d:Dot)=>void
  history?:Visit[];tourStops?:Stop[];openStop:(t:Stop)=>void;activeTheme?:Skin['shade'];spotlights?:string[]
  pockets?:Neighborhoods;engine?:MarketEngine;glass?:PocketLayer;setGlass:(layer?:PocketLayer)=>void;inspect:(site:Site)=>void
  probe?:Site;anchor?:Site;studyList:boolean;shape?:Area;comparison?:Area;onMoveSite:(site:Site,moving:boolean)=>void
  change:(next:Partial<Skin>)=>void;reset:()=>void
  within?:Within[];trip?:Trip;route?:CommuteResult;placing?:End;place:(end:End,point:Point,zip:string)=>void
  compact:boolean;sites:ReturnType<typeof sharedSites>
  stories:Story[];visit:(r:Region)=>void;ads:Set<string>;compare:string;clean:boolean;toggleClean:()=>void
}
async function shapes() {
  const r=await fetch('/data/chicago-zctas-2020.geojson')
  if(!r.ok)throw Error('ZIP boundaries unavailable')
  return outlines(await r.json() as Shapes)
}
const boundariesQuery={queryKey:['explore-areas'],queryFn:shapes,staleTime:Infinity,retry:1}
export function pointZip(client:QueryClient,p:Point) {
  const shapes=client.getQueryData<ReturnType<typeof outlines>>(boundariesQuery.queryKey)
  return shapes?.find(item=>item.test(...p))?.zip??''
}
const gridQuery={queryKey:['explore-grid-v1'],queryFn:getGrid,staleTime:Infinity,retry:1}
const streetQuery={queryKey:['explore-basemap'],queryFn:loadBasemap,staleTime:300000}
export function prepareAtlas(client:QueryClient) {
  // Nothing here depends on the roster. Start these with the directory
  // request and share the in-flight results with the mounted map.
  void client.prefetchQuery(boundariesQuery)
  void client.prefetchQuery(gridQuery)
  void client.prefetchQuery(streetQuery)
  void client.prefetchQuery(geographyQuery)
}

function Streets({view,size,day}:{view:Camera;size:Size;day:boolean}) {
  const el=useRef<HTMLDivElement>(null)
  const land=useRef<HTMLCanvasElement>(null)
  const live=useRef<MapLibre|undefined>(undefined)
  const [unavailable,setUnavailable]=useState(false)
  const base=useQuery(streetQuery)
  const reduced=unavailable || !!base.data?.reduced
  const edges=useQuery({queryKey:['explore-land'],queryFn:localLand,enabled:reduced,staleTime:Infinity,retry:1})
  useLayoutEffect(()=>{
    if(reduced && edges.data && land.current)paintLand(surface(land.current,size),view,size,day,edges.data)
  },[reduced,edges.data,size,view,day])
  const style=useMemo(()=>base.data && !base.data.reduced?baseStyle(base.data.style,day):null,[base.data,day])
  const initial=useRef(view)
  useLayoutEffect(()=>{
    initial.current=view
    const map=live.current
    if(map) {
      if(map.getContainer().clientWidth!==map.getCanvas().clientWidth || map.getContainer().clientHeight!==map.getCanvas().clientHeight)map.resize()
      map.jumpTo({center:view.center,zoom:view.zoom})
    }
  },[view,size])
  useEffect(()=>{
    if(!style || !el.current)return
    let disposed=false
    const host=el.current
    const load=async()=>{
      try {
        const lib=await import('maplibre-gl')
        if(disposed)return
        const map=new lib.Map({container:host,style,center:initial.current.center,zoom:initial.current.zoom,
          interactive:false,attributionControl:false,renderWorldCopies:false,fadeDuration:0,canvasContextAttributes:{antialias:false}})
        live.current=map
        map.on('sourcedata',e=>{if(!disposed && e.sourceId==='openmaptiles' && e.sourceDataType==='content' && e.tile)setUnavailable(false)})
        map.on('error',e=>{if(!disposed && 'sourceId' in e && e.sourceId==='openmaptiles' && !map.isSourceLoaded('openmaptiles'))setUnavailable(true)})
        map.getCanvas().tabIndex=-1
      } catch {if(!disposed)setUnavailable(true)}
    }
    void load()
    return ()=>{disposed=true;live.current?.remove();live.current=undefined}
  },[style])
  return <><div aria-hidden="true" className="xp-streets" ref={el}/>
    {reduced&&<canvas aria-hidden="true" ref={land} className="xp-streets xp-local"/>}</>
}
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const moveAt=(e:Pointer,el:HTMLElement):Point=>{
  const rect=el.getBoundingClientRect()
  return [e.clientX-rect.left,e.clientY-rect.top]
}
const mid=(size:Size):Point=>[size.width/2,size.height/2]
const defaultCam:Camera={center:[-87.99,41.81],zoom:8}
const symbols={work:BriefcaseBusiness,buy:KeyRound,space:TrendingUp,cluster:Building2,shift:Waypoints,mix:ScanLine}
export function Atlas({inventory:data,skin,bench,saved,current,selected,locked,radius,panel,jump,hover,pick,probe,anchor,studyList,shape,comparison,onMoveSite,addresses,group,office,history,tourStops,openStop,activeTheme,spotlights,pockets,engine,glass,setGlass,inspect,change,reset,within,trip,route,placing,place,compact,sites,stories,visit,ads,compare,clean,toggleClean,brief}:Props) {
  const root=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),over=useRef<HTMLCanvasElement>(null)
  const [size,resize]=useState<Size>({width:0,height:0})
  const [view,set]=useState<Camera>(defaultCam)
  const [scopePosition,position]=useState<Point>()
  const [tip,peek]=useState<{id:string;xy:Point;others:number;bubble?:Badge}>()
  const badges=useRef<Badge[]>([])
  const [drag,setDrag]=useState<{end:End;xy:Point}>()
  const queue=useRef(0)
  const camera=useRef(defaultCam)
  const points=useRef(new Map<number,Point>())
  const press=useRef(0)
  const gesture=useRef<{start:Point;moved:boolean;end?:End|'probe';offset?:Point}>({start:[0,0],moved:false})
  const file=useQuery(boundariesQuery)
  const grid=useQuery(gridQuery)
  const {index}=useFinder()
  const samples=useMemo(()=>{
    if(!grid.data)return
    const scope=new Set(index.regions.map(r=>r.zip))
    const all:Point[]=[]
    for(const row of index.rows) {
      if(row.point)all.push(row.point)
      else scope.delete(row.zip)
    }
    return sampleRatios(grid.data,all,scope).values
  },[grid.data,index.rows,index.regions])
  const field=useMemo(()=>grid.data && samples?buildSurface(grid.data,samples,skin.day):undefined,[grid.data,samples,skin.day])
  const displaySkin=useMemo(()=>activeTheme?{...skin,shade:activeTheme,bubbles:'none' as const}:skin,[skin,activeTheme])
  const layer=useMemo(()=>isLayer(displaySkin.shade)?pockets&&pocketSurface(pockets,displaySkin.shade,skin.day):field,[field,pockets,displaySkin.shade,skin.day])
  const secondary=useMemo(()=>pockets&&glass?pocketSurface(pockets,glass,skin.day):undefined,[pockets,glass,skin.day])
  const scope=useMemo(()=>limitGlass(size,scopePosition,!!probe||panel),[size,scopePosition,probe,panel])
  const areas=useMemo(()=>{
    const items=districts(file.data||[],data,displaySkin.shade,bench)
    if(!history)return items
    const levels=new Map(history.map(v=>[v.zip,Math.min(3,v.days)]))
    const palette=skin.day?['','#aba2ff','#7160e5','#3826ad']:['','#5a5096','#928af0','#d0c5ff']
    return items.map(item=>({...item,color:palette[levels.get(item.zip)??0]}))
  },[file.data,data,displaySkin.shade,bench,history,skin.day])
  const located=useMemo(()=>within&&new Map(within.map(v=>[v.dot.row.id,v])),[within])
  const dots=useMemo(()=>prepare(data.dots),[data.dots])
  const pins=useMemo(()=>visiblePins(dots,view,size),[dots,view,size])
  const visible=useMemo(()=>size.width?inFrame(pins,size):data.dots,[size,pins,data.dots])
  const annotations=useMemo(()=>skin.callouts && skin.bubbles==='none' && !clean && !trip && !locked && !glass?placeStories(stories,view,size,pins):[],
    [skin.callouts,skin.bubbles,clean,trip,locked,glass,stories,view,size,pins])
  const labels=useMemo(()=>current?annotations.filter(a=>a.x+a.w<size.width-368):annotations,[annotations,current,size.width])
  const candidates=useMemo(()=>pockets?notablePlaces(pockets):[],[pockets])
  const notes=useMemo(()=>skin.callouts&&skin.labels&&skin.bubbles==='none'&&!trip&&!clean&&!glass&&!panel&&!locked&&!tourStops?
    localLabels(view,size,pins,skin.shade,candidates,addresses,ads,!!current):[],
    [view,size,pins,skin,clean,panel,locked,trip,glass,candidates,addresses,ads,current,tourStops])
  const numbers=useMemo(()=>tourStops&&!clean?numberedStops(tourStops,view,size):[],[tourStops,clean,view,size])
  const pending=useRef<{zip:string;timer:number;point?:Point;id?:string}>({zip:'',timer:0})
  function stopHover(){
    clearTimeout(pending.current.timer)
    pending.current.timer=0
    pending.current.zip=''
  }
  useEffect(()=>{stopHover();return ()=>{stopHover();clearTimeout(press.current)}},[locked,trip,clean,jump,glass])
  const f=frame(view,size)
  const zoom=useCallback((next:Camera,animate=false)=>{
    cancelAnimationFrame(queue.current)
    const start=performance.now(),before=camera.current
    const immediate=!animate || matchMedia('(prefers-reduced-motion: reduce)').matches
    if(immediate)camera.current=next
    const tick=(time:number)=>{
      const u=immediate?1:1-Math.pow(1-clamp((time-start)/410,0,1),3)
      const blend=(a:number,b:number)=>a+(b-a)*u
      const value:Camera=u===1?next:{zoom:blend(before.zoom,next.zoom),center:[blend(before.center[0],next.center[0]),blend(before.center[1],next.center[1])]}
      set(value)
      camera.current=value
      if(u<1) queue.current=requestAnimationFrame(tick)
    }
    queue.current=requestAnimationFrame(tick)
  },[])
  useLayoutEffect(()=>{
    const el=root.current!
    const measure=()=>resize({width:el.clientWidth,height:el.clientHeight})
    const ro=new ResizeObserver(measure)
    ro.observe(el);measure()
    const wheel=(e:WheelEvent)=>{
      e.preventDefault()
      stopHover()
      const rect=el.getBoundingClientRect()
      const pivot:Point=[e.clientX-rect.left,e.clientY-rect.top]
      const dy=e.deltaY*(e.deltaMode===1?20:e.deltaMode===2?400:1)
      const prev=camera.current
      peek(undefined)
      zoom(slide(prev,pivot,pivot,prev.zoom-clamp(dy*(e.ctrlKey?0.023:0.005),-1,1),{width:rect.width,height:rect.height}))
    }
    // Pointer handlers already consume map taps. A phone may retarget the
    // compatibility click to a guide button that just opened under the finger.
    // Keep native lens controls and double taps on the map itself working.
    const release=(e:TouchEvent)=>{
      const t=e.changedTouches[0]
      if(!t||!e.cancelable||!(e.target instanceof Element)||e.target.closest('.xp-scope'))return
      if(!el.contains(document.elementFromPoint(t.clientX,t.clientY)))e.preventDefault()
    }
    el.addEventListener('wheel',wheel,{passive:false})
    el.addEventListener('touchend',release,{passive:false})
    return ()=>{
      ro.disconnect()
      cancelAnimationFrame(queue.current)
      el.removeEventListener('wheel',wheel)
      el.removeEventListener('touchend',release)
    }
  },[zoom])
  const offset=panel && !glass && size.width<=800 && size.height>=450 && !clean?Math.round(size.height*.24):0
  const last=useRef<{jump:Jump;size:Size;offset:number}|undefined>(undefined)
  const beforeTrip=useRef<{camera:Camera;size:Size}|undefined>(undefined)
  useLayoutEffect(()=>{
    if(!size.width || !size.height)return
    const old=last.current
    last.current={jump,size,offset}
    if(old && !old.jump.drive && jump.drive)beforeTrip.current={camera:camera.current,size}
    if(old?.jump.drive && jump.restore && beforeTrip.current?.size.width===size.width && beforeTrip.current.size.height===size.height) {
      zoom(beforeTrip.current.camera,true)
      return
    }
    if(old?.jump===jump && old.size.width===size.width && Math.abs(old.size.height-size.height)<120) {
      if(old.offset!==offset)zoom(slide(camera.current,[0,0],[0,old.offset-offset],camera.current.zoom,size))
      return
    }
    const small=size.width<=800
    const margin=jump.points?.length && !jump.drive && !jump.overview?(small?12:26):0
    const b=visibleBox(size,!!jump.drive,compact,!!jump.points?.length&&!jump.overview)
    const box=jump.tour?tourBox(size):{left:b.left+margin,top:b.top+margin,right:b.right-margin,bottom:b.bottom-margin}
    const whole=fit(jump.points?.length?jump.points:data.dots.map(d=>d.point),size,box,jump.zoom??(jump.drive?13:10.2))
    const next=offset?slide(whole,[0,0],[0,-offset],whole.zoom,size):whole
    if(!old){camera.current=next;set(next)}
    else zoom(next,true)
  },[jump,size,zoom,data,compact,offset])
  useLayoutEffect(()=>{
    if(!canvas.current || !size.width)return
    const c=surface(canvas.current,size)
    const boxes=labels.flatMap(a=>[[a.x+a.w/2,a.y+a.h/2,a.w,a.h],[a.pin[0],a.pin[1],12,12]])
    for(const n of notes)boxes.push([n.x+n.w/2,n.y+n.h/2,n.w,n.h],[n.px,n.py,19,18])
    for(const n of numbers)boxes.push([n.x,n.y,37,37])
    if(secondary)boxes.push([scope.xy[0],scope.xy[1]-scope.r,156,42],[scope.xy[0],scope.xy[1]+scope.r,166,60])
    badges.current=paint(c,view,size,areas,data,pins,displaySkin,saved,ads,boxes,layer,drag?undefined:route,secondary?{...scope,field:secondary}:undefined,
      new Set(notes.flatMap(n=>n.office?[n.office.row.id]:[])))
  },[size,view,data,displaySkin,areas,pins,saved,route,drag,ads,labels,notes,numbers,layer,scope,secondary])
  const hot=tip?.id || selected
  const network=skin.lens==='practice'||selected===hot?sites.get(hot):undefined
  useLayoutEffect(()=>{
    if(!over.current || !size.width)return
    const c=surface(over.current,size)
    const area=trip||probe||selected?undefined:areas.find(a=>a.zip===current)
    const pin=pins.find(p=>p.dot.row.id===hot)
    if(comparison)paintStudy(c,view,size,comparison,skin.day,true)
    if(shape)paintStudy(c,view,size,shape,skin.day)
    if(located) {
      c.save()
      const r=clamp(3.4+view.zoom-9,3.2,8)
      for(const p of pins) {
        const v=located.get(p.dot.row.id)
        if(!v)continue
        c.fillStyle=v.job?'#ffb82d':v.equity?'#cb61eb':skin.day?'#007665':'#4aefcf'
        c.strokeStyle=skin.day?'#fff':'#191933'
        c.lineWidth=1.5;c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fill();c.stroke()
        if(v.job||v.equity) {
          c.strokeStyle=skin.day?'#342c62':'#f6f4ff';c.lineWidth=1
          c.beginPath();c.arc(p.x,p.y,r+1.5,0,Math.PI*2);c.stroke()
        }
      }
      c.restore()
    }
    if(spotlights?.length) {
      c.save()
      const focus=new Set(spotlights),r=spotlights.length>35?clamp(view.zoom-5,4,8):9
      c.lineWidth=spotlights.length>35?1.5:2;c.strokeStyle=skin.day?'#600269':'#fff'
      for(const p of pins)if(focus.has(p.dot.row.id)) {
        c.beginPath();c.arc(p.x,p.y,r,0,2*Math.PI);c.stroke()
      }
      c.restore()
    }
    if(compare && compare!==current)highlight(c,view,size,areas.find(a=>a.zip===compare),'#c93286')
    const showRadius=locked && !selected && !compare && !!area && !!data.byZip.get(area.zip)?.region.radius?.ratio && (radius||['flow','balance','reach'].includes(skin.shade))
    highlight(c,view,size,area,skin.day?'#3424c2':'#f3efff',pin,network?.offices,showRadius)
  },[size,areas,current,hot,pins,view,skin.day,skin.shade,trip,network,locked,compare,selected,data,radius,probe,shape,comparison,spotlights,located])
  function at(p:Point) {
    return areas.find(a=>a.test(...p))?.zip||''
  }
  function down(e:Pointer,end?:End|'probe') {
    if(e.button!==0 || !root.current)return
    e.stopPropagation()
    stopHover()
    root.current.setPointerCapture(e.pointerId)
    cancelAnimationFrame(queue.current)
    const xy=moveAt(e,root.current)
    if(gesture.current.end==='probe'&&points.current.size&&probe)onMoveSite(probe,false)
    points.current.set(e.pointerId,xy)
    const base=end==='probe'?(probe?f.screen(probe.point):xy):trip && end?f.screen(trip[end].point):xy
    gesture.current={start:xy,moved:points.current.size>1,end,offset:[base[0]-xy[0],base[1]-xy[1]]}
    clearTimeout(press.current)
    // On a crowded phone map, holding anywhere inside a ZIP still reaches
    // the area guide, even when a short tap would pick an office.
    if(!end&&!trip&&e.pointerType==='touch'&&points.current.size===1) {
      const pt=f.point(xy),zip=at(pt)
      if(validPoint(pt))press.current=window.setTimeout(()=>{
        gesture.current.moved=true
        pick(zip,[],pt)
      },450)
    }
    peek(undefined)
  }
  function move(e:Pointer) {
    const el=root.current!
    const xy=moveAt(e,el)
    const active=points.current,old=active.get(e.pointerId)
    if(!old) {
      if(e.pointerType!=='mouse' || active.size)return
      const bubble=bubbleAt(badges.current,xy)
      const hits=bubble?[]:hit(pins,xy,view.zoom<11?4.8:8)
      const pin=hits[0]
      const pt=pin?.dot.point??f.point(xy)
      const zip=bubble?.zip||pin?.dot.row.zip||at(pt)
      if(!locked && !trip && !clean && !glass) {
        // Dwell on a ZIP change. Once in a ZIP, sample the latest position
        // at a bounded cadence, including any exact practice pin under it.
        if(pending.current.zip!==zip)stopHover()
        pending.current.zip=zip
        pending.current.point=bubble?undefined:pt
        pending.current.id=pin?.dot.row.id
        if(!pending.current.timer && (zip || !compare&&current))pending.current.timer=window.setTimeout(()=>{
          const p=pending.current
          p.timer=0
          hover(p.zip,p.point,p.id)
        },zip?zip===current?58:110:420)
      }
      el.style.cursor=placing?'crosshair':pin||bubble?'pointer':'grab'
      peek(bubble?{id:'',xy:[bubble.x,bubble.y],others:0,bubble}:pin && !placing?{xy:[pin.x,pin.y],id:pin.dot.row.id,others:hits.length-1}:undefined)
      return
    }
    const g=gesture.current
    if(!g.moved && distance(xy,g.start)<4)return
    clearTimeout(press.current)
    g.moved=true
    active.set(e.pointerId,xy)
    const prev=camera.current
    const second=[...active].find(([id])=>id!==e.pointerId)?.[1]
    if(second) {
      if(g.end==='probe'&&probe)onMoveSite(probe,false)
      g.end=undefined
      setDrag(undefined)
      const diff=Math.log2(Math.max(1,distance(xy,second))/Math.max(1,distance(old,second)))
      zoom(slide(prev,midpoint(old,second),midpoint(xy,second),prev.zoom+diff,size))
    } else if(g.end==='probe') {
      const pt=f.point([xy[0]+(g.offset?.[0]||0),xy[1]+(g.offset?.[1]||0)])
      if(validPoint(pt))onMoveSite({point:pt,zip:at(pt)},true)
    } else if(g.end) {
      setDrag({end:g.end,xy:[xy[0]+(g.offset?.[0]||0),xy[1]+(g.offset?.[1]||0)]})
    } else {
      zoom(slide(prev,old,xy,prev.zoom,size))
    }
  }
  function up(e:Pointer) {
    clearTimeout(press.current)
    if(!points.current.delete(e.pointerId))return
    const {moved,end,offset}=gesture.current
    if(points.current.size)return
    const xy=moveAt(e,root.current!)
    setDrag(undefined)
    if(end==='probe') {
      const pt=f.point([xy[0]+(offset?.[0]||0),xy[1]+(offset?.[1]||0)])
      if(moved&&validPoint(pt))onMoveSite({point:pt,zip:at(pt)},false)
      else if(!moved&&probe?.office&&!anchor)pick(probe.zip,[probe.office],probe.point)
      else if(probe)onMoveSite(probe,false)
      return
    }
    if(end) {
      if(moved) {
        const p=f.point([xy[0]+(offset?.[0]||0),xy[1]+(offset?.[1]||0)])
        place(end,p,at(p))
      }
      return
    }
    if(moved)return
    const pt=f.point(xy),zip=at(pt)
    if(placing){place(placing,pt,zip);return}
    const bubble=bubbleAt(badges.current,xy)
    if(bubble){pick(bubble.zip,[]);return}
    const hits=hit(pins,xy,e.pointerType==='mouse'?(view.zoom<11?4.8:8):view.zoom<10.5?8:12)
    pick(hits[0]?.dot.row.zip||zip,hits.map(p=>p.dot.row.id),pt)
  }
  function bump(n:number,p:Point=offset?[size.width/2,size.height/2-offset]:mid(size)) {
    const prev=camera.current
    zoom(slide(prev,p,p,prev.zoom+n,size),true)
  }
  const hoverDot=tip && data.byId.get(tip.id)
  const hoverArea=tip?.bubble && data.byZip.get(tip.bubble.zip)?.region
  const milePx=f.s/360/51.47
  const miles=[.05,.1,.25,.5,1,2,5,10,20,50].filter(n=>n*milePx<90).at(-1)??.05
  return <>
    <div className="xp-chart" aria-label="Interactive Chicagoland map" role="region" tabIndex={0} ref={root}
      data-zoom={view.zoom.toFixed(2)} data-offices={data.dots.length} data-visible={visible.length} data-areas={areas.length}
      onPointerDown={e=>down(e)} onPointerMove={move} onPointerUp={up}
      onPointerCancel={e=>{clearTimeout(press.current);points.current.delete(e.pointerId);setDrag(undefined)
        if(gesture.current.end==='probe'&&probe)onMoveSite(probe,false)}}
      onContextMenu={e=>e.preventDefault()}
      onPointerLeave={()=>{peek(undefined);stopHover()}}
      onDoubleClick={e=>{
        const rect=root.current!.getBoundingClientRect()
        bump(1,[e.clientX-rect.left,e.clientY-rect.top])
      }}
      onKeyDown={e=>{
        const delta:Record<string,Point>={ArrowLeft:[95,0],ArrowRight:[-95,0],ArrowUp:[0,95],ArrowDown:[0,-95]}
        if(e.key==='+'||e.key==='=')bump(1)
        else if(e.key==='-')bump(-1)
        else if(e.key==='Enter') {
          const pos=view.center,area=at(pos)
          if(placing)place(placing,pos,area)
          else if(validPoint(pos))pick(area,[],pos)
        } else if(delta[e.key])zoom(slide(view,[0,0],delta[e.key],view.zoom,size),true)
        else return
        e.preventDefault()
      }}>
      {size.width>0 && <Streets view={view} size={size} day={skin.day}/>}
      <canvas className="xp-plot" aria-hidden="true" ref={canvas}/>
      <canvas className="xp-highlight" aria-hidden="true" ref={over}/>
      {labels.length>0 && <svg className="xp-leaders" aria-hidden="true" width={size.width} height={size.height}>
        {labels.map(({story,x,y,h,w,pin:[a,b],left})=>{
          const u=x+(left?w:0),v=y+h/2
          const d='M'+a+' '+b+' Q'+(a+(u-a)*.35)+' '+v+' '+u+' '+v
          return <g key={story.area.zip} data-kind={story.kind}>
            <path d={d} strokeWidth={4} stroke={skin.day?'#ffffffcc':'#141632dd'} fill="none"/>
            <path d={d} strokeWidth={1.6} stroke="var(--mark)" fill="none"/>
            <circle cx={a} cy={b} r="11" fill="var(--mark)" opacity=".24"/>
            <circle cx={a} cy={b} r="5" fill="none" stroke="white" strokeWidth="4"/>
            <circle cx={a} cy={b} r="5" fill="none" stroke="var(--mark)" strokeWidth="2"/>
          </g>
        })}
      </svg>}
      {(notes.length>0||numbers.length>0)&&<svg className="xp-leaders" aria-hidden="true" width={size.width} height={size.height}>
        {notes.map(n=><g key={n.id} data-kind={n.site?'garden':n.group?'space':'buy'}>
          <path d={'M'+n.px+' '+n.py+' L'+(n.x+n.w/2)+' '+(n.y+n.h/2)} stroke="var(--mark)" strokeWidth={1.5}/>
          <circle cx={n.px} cy={n.py} r={n.site?4:8} fill={n.site?'var(--mark)':'none'} stroke={n.site?'white':'var(--mark)'} strokeWidth={1.7}/>
        </g>)}
        {numbers.map(({x,y,px,py,t})=>x!==px||y!==py?<g key={t.id} data-kind={tone(t.kind)}>
          <path d={'M'+px+' '+py+' L'+x+' '+y} stroke="var(--mark)" strokeWidth={1.5} strokeDasharray="3 2"/>
          <circle cx={px} cy={py} r={3} fill="var(--mark)" stroke="white"/>
        </g>:null)}
      </svg>}
      <span aria-hidden="true" className="xp-aim"/>
      {!clean&&!trip&&probe&&[anchor,probe].map((site,i)=>{
        if(!site || !i&&site.point[0]===probe.point[0]&&site.point[1]===probe.point[1])return null
        const [x,y]=f.screen(site.point)
        return <span key={i} className="xp-probe" role="img" aria-label={!i?'Pin A':studyList?'Analysis pin':locked?'Drag analysis pin':'Cursor location'}
          data-preview={!locked} data-a={!i} data-static={!i||studyList} style={{left:x,top:y}}
          onPointerDown={e=>{if(i&&locked)down(e,'probe')}}>
          {locked&&(anchor?<strong>{!i||!comparison?'A':'B'}</strong>:<Crosshair size={17}/>)}
        </span>
      })}
      {trip && (['home','work'] as const).map(end=>{
        if(trip[end].missing||within&&end==='work')return null
        const [x,y]=drag?.end===end?drag.xy:f.screen(trip[end].point)
        const Icon=end==='home'?Home:BriefcaseBusiness
        return <span key={end} className={'xp-marker xp-'+end} role="img" aria-label={'Drag '+end+' pin'}
          style={{left:x,top:y}} onPointerDown={e=>down(e,end)}><Icon size={18}/></span>
      })}
      {glass&&<Magnifier xy={scope.xy} r={scope.r} point={f.point(scope.xy)} engine={engine} kind={glass}
        change={setGlass} position={p=>position(limitGlass(size,p,!!probe||panel).xy)} close={()=>setGlass(undefined)} inspect={()=>{
          const pt=f.point(scope.xy)
          setGlass(undefined);inspect({point:pt,zip:at(pt)})
        }}/>}
      {hoverDot && tip && <div className="xp-tip" style={{left:clamp(tip.xy[0]-102,8,size.width-244),top:tip.xy[1]>112?tip.xy[1]-16:tip.xy[1]+17,transform:tip.xy[1]>112?'translateY(-100%)':''}}>
        <strong>{hoverDot.row.name}</strong>
        <span><i style={{background:palette[hoverDot.bin.color][skin.day?1:0]}}/>{hoverDot.bin.label}</span>
        {located?.has(hoverDot.row.id)&&<span>{both(located.get(hoverDot.row.id)!.out,located.get(hoverDot.row.id)!.back)}</span>}
        {ads.has(hoverDot.row.id)&&hoverDot.bin.id==='equity'&&<span>Also has a checked ad</span>}
        {network && <span>{network.offices.length} offices share this domain</span>}
        <small>{hoverDot.row.office.city} · {hoverDot.row.zip}{!!tip.others && ' · +'+tip.others+' close by'}</small>
      </div>}
      {hoverArea && tip?.bubble && <div className="xp-tip" style={{left:clamp(tip.xy[0]-102,8,size.width-244),top:tip.xy[1]>112?tip.xy[1]-29:tip.xy[1]+29,transform:tip.xy[1]>112?'translateY(-100%)':''}}>
        <strong>{hoverArea.name} · {hoverArea.zip}</strong>
        <span>{bubbleLabels[skin.bubbles]} · {tip.bubble.label}</span>
      </div>}
    </div>
    {labels.map(({story,x,y,h,w})=>{
      const Icon=symbols[story.kind]
      return <button key={story.area.zip} className="xp-callout xp-glass" data-kind={story.kind} title={story.why}
        style={{left:x,top:y,width:w,height:h}} onClick={()=>visit(story.area)}>
        <i><Icon size={17}/></i><span><strong>{shortName(story.area)}</strong><small>{story.title}</small><em>{story.context}</em></span><ArrowUpRight size={13}/>
      </button>
    })}
    {notes.map(n=><button key={n.id} className="xp-local-label xp-glass" data-kind={n.site?'garden':n.group?'space':'buy'}
      style={{left:n.x,top:n.y,width:n.w,height:n.h}} title={n.label+' · '+n.caption}
      onClick={()=>n.group?group(n.group):n.site?inspect(n.site):n.office&&office(n.office)}>
      <strong>{n.label}</strong><span>{n.caption}</span><ArrowUpRight size={12}/>
    </button>)}
    {numbers.map(({x,y,t,i})=>{
      return <button key={t.id} className="xp-tour-spot" data-kind={tone(t.kind)} aria-label={'Stop '+(i+1)+' · '+t.name}
        style={{left:x,top:y}} onClick={()=>openStop(t)}><strong>{i+1}</strong><span>{t.name}<small>{t.metric}</small></span></button>
    })}
    {!clean&&!trip&&brief(visible)}
    <div className="xp-controls xp-glass">
      <button aria-label="Zoom in" title="Zoom in" onClick={()=>bump(1)}><Plus/></button>
      <button aria-label="Zoom out" title="Zoom out" onClick={()=>bump(-1)}><Minus/></button>
      <button aria-label="Show whole region" title="Show whole region" onClick={reset}><LocateFixed/></button>
      {!trip&&!clean&&<button aria-label="Comparison lens" title="Drag a second map layer over the map" aria-pressed={!!glass}
        onClick={()=>{position(undefined);setGlass(glass?undefined:displaySkin.shade==='localIncome'||displaySkin.shade==='income'?'localSupply':'localIncome')}}><SearchCheck/></button>}
      <button aria-label={skin.day?'Night map':'Day map'} title={skin.day?'Night map':'Day map'} onClick={()=>change({day:!skin.day})}>{skin.day?<Moon/>:<Sun/>}</button>
      <button aria-label={clean?'Restore map tools':'Hide map tools'} aria-pressed={clean} title={clean?'Restore map tools':'Hide map tools'} onClick={toggleClean}>{clean?<Minimize/>:<Maximize/>}</button>
    </div>
    <div className="xp-north" aria-hidden="true"><Compass size={16}/>N</div>
    <div className="xp-scale" style={{width:miles*milePx}}>{miles} mi</div>
    {file.isError && <button className="xp-retry" onClick={()=>void file.refetch()}>Reload ZIP boundaries</button>}
    {skin.shade==='flow' && grid.isError && <button className="xp-retry xp-grid-error" onClick={()=>void grid.refetch()}>Reload market shading</button>}
    <div className="xp-credit">
      <span className="xp-fallback">Street detail unavailable · </span>
      <span className="xp-map-credit"><a href="https://openfreemap.org/" rel="noreferrer" target="_blank">OpenFreeMap</a> · <a href="https://openmaptiles.org/" rel="noreferrer" target="_blank">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">© OpenStreetMap</a> · </span>US Census
    </div>
  </>
}
