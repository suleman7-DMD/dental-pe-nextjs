'use client'

import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type PointerEvent as Pointer} from 'react'
import {useQuery} from '@tanstack/react-query'
import {BriefcaseBusiness,Home,LocateFixed,Minus,Moon,Plus,Sun,Type} from 'lucide-react'
import type {Map as MapLibre} from 'maplibre-gl'
import {loadBasemap} from '@/lib/maps/basemap'
import type {CommuteResult} from '@/lib/maps/commute'
import type {End,Trip} from '@/lib/explore/drive'
import {baseStyle,districts,highlight,outlines,paint,surface,type Shapes,type Skin} from '@/lib/explore/paint'
import {clamp,fit,frame,hit,midpoint,prepare,slide,visibleBox,visiblePins,type Camera,type Size} from '@/lib/explore/viewport'
import {palette,type Inventory,type Point,type Reference,type sharedSites} from '@/lib/explore/model'

export type Jump={points?:Point[];zoom?:number;drive?:boolean}
type Props={
  inventory:Inventory;skin:Skin;bench:Reference;saved:Set<string>
  current:string;selected:string;locked:boolean
  jump:Jump;hover:(zip:string)=>void;pick:(zip:string,ids:string[])=>void
  change:(next:Partial<Skin>)=>void;reset:()=>void
  trip?:Trip;route?:CommuteResult;placing?:End;place:(end:End,point:Point,zip:string)=>void
  compact:boolean;sites:ReturnType<typeof sharedSites>
}
async function shapes() {
  const r=await fetch('/data/chicago-zctas-2020.geojson')
  if(!r.ok)throw Error('ZIP boundaries unavailable')
  return outlines(await r.json() as Shapes)
}

function Streets({view,size,day}:{view:Camera;size:Size;day:boolean}) {
  const el=useRef<HTMLDivElement>(null)
  const live=useRef<MapLibre|undefined>(undefined)
  const [unavailable,setUnavailable]=useState(false)
  const base=useQuery({queryKey:['explore-basemap'],queryFn:loadBasemap,staleTime:300000})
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
        map.on('load',()=>{if(!disposed)setUnavailable(false)})
        map.on('error',e=>{if(!disposed && 'sourceId' in e && e.sourceId==='openmaptiles' && !map.isSourceLoaded('openmaptiles'))setUnavailable(true)})
        map.getCanvas().tabIndex=-1
      } catch {if(!disposed)setUnavailable(true)}
    }
    void load()
    return ()=>{disposed=true;live.current?.remove();live.current=undefined}
  },[style])
  return <><div aria-hidden="true" className="xp-streets" ref={el}/>
    {(unavailable || base.data?.reduced) && <span className="xp-fallback">Street detail unavailable</span>}</>
}
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const moveAt=(e:Pointer,el:HTMLElement):Point=>{
  const rect=el.getBoundingClientRect()
  return [e.clientX-rect.left,e.clientY-rect.top]
}
const mid=(size:Size):Point=>[size.width/2,size.height/2]
const defaultCam:Camera={center:[-87.99,41.81],zoom:8}
export function Atlas({inventory:data,skin,bench,saved,current,selected,locked,jump,hover,pick,change,reset,trip,route,placing,place,compact,sites}:Props) {
  const root=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),over=useRef<HTMLCanvasElement>(null)
  const [size,resize]=useState<Size>({width:0,height:0})
  const [view,set]=useState<Camera>(defaultCam)
  const [tip,peek]=useState<{id:string;xy:Point;others:number}>()
  const [drag,setDrag]=useState<{end:End;xy:Point}>()
  const queue=useRef(0)
  const camera=useRef(defaultCam)
  const points=useRef(new Map<number,Point>())
  const gesture=useRef<{start:Point;moved:boolean;end?:End;offset?:Point}>({start:[0,0],moved:false})
  const file=useQuery({queryKey:['explore-areas'],queryFn:shapes,staleTime:Infinity,retry:1})
  const areas=useMemo(()=>districts(file.data||[],data,skin.shade,bench),[file.data,data,skin.shade,bench])
  const dots=useMemo(()=>prepare(data.dots),[data.dots])
  const pins=useMemo(()=>visiblePins(dots,view,size),[dots,view,size])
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
      const rect=el.getBoundingClientRect()
      const pivot:Point=[e.clientX-rect.left,e.clientY-rect.top]
      const dy=e.deltaY*(e.deltaMode===1?20:e.deltaMode===2?400:1)
      const prev=camera.current
      peek(undefined)
      zoom(slide(prev,pivot,pivot,prev.zoom-clamp(dy*(e.ctrlKey?0.023:0.005),-1,1),{width:rect.width,height:rect.height}))
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>{ro.disconnect();cancelAnimationFrame(queue.current);el.removeEventListener('wheel',wheel)}
  },[zoom])
  const last=useRef<{jump:Jump;size:Size}|undefined>(undefined)
  useLayoutEffect(()=>{
    if(!size.width || !size.height)return
    const old=last.current
    if(old?.jump===jump && old.size.width===size.width && Math.abs(old.size.height-size.height)<120)return
    last.current={jump,size}
    const small=size.width<=800
    const margin=jump.points?.length && !jump.drive?(small?12:26):0
    const b=visibleBox(size,!!jump.drive,compact,!!jump.points?.length)
    const box={left:b.left+margin,top:b.top+margin,right:b.right-margin,bottom:b.bottom-margin}
    const next=fit(jump.points?.length?jump.points:data.dots.map(d=>d.point),size,box,jump.zoom??(jump.drive?13:10.2))
    if(!old){camera.current=next;set(next)}
    else zoom(next,true)
  },[jump,size,zoom,data,compact])
  useLayoutEffect(()=>{
    if(!canvas.current || !size.width)return
    const c=surface(canvas.current,size)
    paint(c,view,size,areas,data,pins,skin,saved,drag?undefined:route)
  },[size,view,data,skin,areas,pins,saved,route,drag])
  const hot=tip?.id || selected
  const network=skin.lens==='practice'?sites.get(hot):undefined
  useLayoutEffect(()=>{
    if(!over.current || !size.width)return
    const c=surface(over.current,size)
    const area=trip?undefined:areas.find(a=>a.zip===current)
    const pin=pins.find(p=>p.dot.row.id===hot)
    highlight(c,view,size,area,skin.day?'#004941':'#c0fff0',pin,network?.offices,skin.lens==='market' || skin.shade==='reach')
  },[size,areas,current,hot,pins,view,skin.day,skin.shade,skin.lens,trip,network])
  function at(p:Point) {
    return areas.find(a=>a.test(...p))?.zip||''
  }
  function down(e:Pointer,end?:End) {
    if(e.button!==0 || !root.current)return
    e.stopPropagation()
    root.current.setPointerCapture(e.pointerId)
    cancelAnimationFrame(queue.current)
    const xy=moveAt(e,root.current)
    points.current.set(e.pointerId,xy)
    const base=trip && end?f.screen(trip[end].point):xy
    gesture.current={start:xy,moved:points.current.size>1,end,offset:[base[0]-xy[0],base[1]-xy[1]]}
    peek(undefined)
  }
  function move(e:Pointer) {
    const el=root.current!
    const xy=moveAt(e,el)
    const active=points.current,old=active.get(e.pointerId)
    if(!old) {
      if(e.pointerType!=='mouse' || active.size)return
      const hits=hit(pins,xy,view.zoom<11?5:9)
      const pin=hits[0]
      const zip=pin?.dot.row.zip||at(f.point(xy))
      if(!locked && !trip && zip)hover(zip)
      el.style.cursor=placing?'crosshair':pin?'pointer':'grab'
      peek(pin && !placing?{xy:[pin.x,pin.y],id:pin.dot.row.id,others:hits.length-1}:undefined)
      return
    }
    const g=gesture.current
    if(!g.moved && distance(xy,g.start)<4)return
    g.moved=true
    active.set(e.pointerId,xy)
    const prev=camera.current
    const second=[...active].find(([id])=>id!==e.pointerId)?.[1]
    if(second) {
      g.end=undefined
      setDrag(undefined)
      const diff=Math.log2(Math.max(1,distance(xy,second))/Math.max(1,distance(old,second)))
      zoom(slide(prev,midpoint(old,second),midpoint(xy,second),prev.zoom+diff,size))
    } else if(g.end) {
      setDrag({end:g.end,xy:[xy[0]+(g.offset?.[0]||0),xy[1]+(g.offset?.[1]||0)]})
    } else {
      zoom(slide(prev,old,xy,prev.zoom,size))
    }
  }
  function up(e:Pointer) {
    if(!points.current.delete(e.pointerId))return
    const {moved,end,offset}=gesture.current
    if(points.current.size)return
    const xy=moveAt(e,root.current!)
    setDrag(undefined)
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
    const hits=hit(pins,xy,e.pointerType==='mouse'?9:16)
    if(hits.length || zip) pick(hits[0]?.dot.row.zip||zip,hits.map(p=>p.dot.row.id))
  }
  function bump(n:number,p=mid(size)) {
    const prev=camera.current
    zoom(slide(prev,p,p,prev.zoom+n,size),true)
  }
  const hoverDot=tip && data.byId.get(tip.id)
  const milePx=f.s/360/51.47
  const miles=[.05,.1,.25,.5,1,2,5,10,20,50].filter(n=>n*milePx<90).at(-1)??.05
  return <>
    <div className="xp-chart" aria-label="Interactive Chicagoland map" role="region" tabIndex={0} ref={root}
      data-zoom={view.zoom.toFixed(2)} data-offices={data.dots.length} data-visible={pins.length} data-areas={areas.length}
      onPointerDown={e=>down(e)} onPointerMove={move} onPointerUp={up}
      onPointerCancel={e=>{points.current.delete(e.pointerId);setDrag(undefined)}}
      onPointerLeave={()=>peek(undefined)}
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
          else if(area)pick(area,[])
        } else if(delta[e.key])zoom(slide(view,[0,0],delta[e.key],view.zoom,size),true)
        else return
        e.preventDefault()
      }}>
      {size.width>0 && <Streets view={view} size={size} day={skin.day}/>}
      <canvas className="xp-plot" aria-hidden="true" ref={canvas}/>
      <canvas className="xp-highlight" aria-hidden="true" ref={over}/>
      <span aria-hidden="true" className="xp-aim"/>
      {trip && (['home','work'] as const).map(end=>{
        const [x,y]=drag?.end===end?drag.xy:f.screen(trip[end].point)
        const Icon=end==='home'?Home:BriefcaseBusiness
        return <span key={end} className={'xp-marker xp-'+end} role="img" aria-label={'Drag '+end+' pin'}
          style={{left:x,top:y}} onPointerDown={e=>down(e,end)}><Icon size={18}/></span>
      })}
      {hoverDot && tip && <div className="xp-tip" style={{left:clamp(tip.xy[0]-110,8,size.width-250),top:tip.xy[1]>110?tip.xy[1]-16:tip.xy[1]+17,transform:tip.xy[1]>110?'translateY(-100%)':''}}>
        <strong>{hoverDot.row.name}</strong>
        <span><i style={{background:palette[hoverDot.bin.color][0]}}/>{hoverDot.bin.label}</span>
        {network && <span>{network.offices.length} offices share this domain</span>}
        <small>{hoverDot.row.office.city} · {hoverDot.row.zip}{!!tip.others && ' · +'+tip.others+' close by'}</small>
      </div>}
    </div>
    <div className="xp-controls xp-glass">
      <button aria-label="Zoom in" title="Zoom in" onClick={()=>bump(1)}><Plus/></button>
      <button aria-label="Zoom out" title="Zoom out" onClick={()=>bump(-1)}><Minus/></button>
      <button aria-label="Show whole region" title="Show whole region" onClick={reset}><LocateFixed/></button>
      <button aria-label="Place labels" title="Place labels" aria-pressed={skin.labels} onClick={()=>change({labels:!skin.labels})}><Type/></button>
      <button aria-label={skin.day?'Night map':'Day map'} title={skin.day?'Night map':'Day map'} onClick={()=>change({day:!skin.day})}>{skin.day?<Moon/>:<Sun/>}</button>
    </div>
    <div className="xp-scale" style={{width:miles*milePx}}>{miles} mi</div>
    {file.isError && <button className="xp-retry" onClick={()=>void file.refetch()}>Reload ZIP boundaries</button>}
    <div className="xp-credit"><a href="https://openfreemap.org/" rel="noreferrer" target="_blank">OpenFreeMap</a> · <a href="https://openmaptiles.org/" rel="noreferrer" target="_blank">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">© OpenStreetMap</a> · US Census</div>
  </>
}
