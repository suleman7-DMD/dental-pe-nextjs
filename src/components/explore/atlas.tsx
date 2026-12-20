'use client'

import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode,type PointerEvent as Pointer} from 'react'
import {useQuery,type QueryClient} from '@tanstack/react-query'
import {ArrowUpRight,BriefcaseBusiness,Building2,Compass,Home,KeyRound,LocateFixed,Maximize,Minimize,Minus,Moon,Plus,ScanLine,Sun,TrendingUp,Waypoints} from 'lucide-react'
import type {Map as MapLibre} from 'maplibre-gl'
import {loadBasemap} from '@/lib/maps/basemap'
import type {CommuteResult} from '@/lib/maps/commute'
import type {End,Trip} from '@/lib/explore/drive'
import {baseStyle,districts,highlight,localLand,outlines,paint,paintLand,surface,type Shapes,type Skin} from '@/lib/explore/paint'
import {clamp,fit,frame,hit,inFrame,midpoint,prepare,slide,visibleBox,visiblePins,type Camera,type Size} from '@/lib/explore/viewport'
import {palette,type Dot,type Inventory,type Point,type Reference,type sharedSites} from '@/lib/explore/model'
import {buildSurface,getGrid,sampleRatios} from '@/lib/explore/field'
import {bubbleAt,bubbleLabels,placeStories,type Badge} from '@/lib/explore/annotations'
import {shortName,type Story} from '@/lib/explore/insights'
import type {Region} from '@/lib/opportunities/recommend'
import {useFinder} from '../opportunities/context'

export type Jump={points?:Point[];zoom?:number;drive?:boolean;overview?:boolean;restore?:boolean}
type Props={
  brief:(visible:Dot[])=>ReactNode
  inventory:Inventory;skin:Skin;bench:Reference;saved:Set<string>
  current:string;selected:string;locked:boolean;radius:boolean;panel:boolean
  jump:Jump;hover:(zip:string)=>void;pick:(zip:string,ids:string[])=>void
  change:(next:Partial<Skin>)=>void;reset:()=>void
  trip?:Trip;route?:CommuteResult;placing?:End;place:(end:End,point:Point,zip:string)=>void
  compact:boolean;sites:ReturnType<typeof sharedSites>
  stories:Story[];visit:(r:Region)=>void;ads:Set<string>;compare:string;clean:boolean;toggleClean:()=>void
}
async function shapes() {
  const r=await fetch('/data/chicago-zctas-2020.geojson')
  if(!r.ok)throw Error('ZIP boundaries unavailable')
  return outlines(await r.json() as Shapes)
}
const boundariesQuery={queryKey:['explore-areas'],queryFn:shapes,staleTime:Infinity,retry:1}
const gridQuery={queryKey:['explore-grid-v1'],queryFn:getGrid,staleTime:Infinity,retry:1}
const streetQuery={queryKey:['explore-basemap'],queryFn:loadBasemap,staleTime:300000}
export function prepareAtlas(client:QueryClient) {
  // Nothing here depends on the roster. Start these with the directory
  // request and share the in-flight results with the mounted map.
  void client.prefetchQuery(boundariesQuery)
  void client.prefetchQuery(gridQuery)
  void client.prefetchQuery(streetQuery)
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
export function Atlas({inventory:data,skin,bench,saved,current,selected,locked,radius,panel,jump,hover,pick,change,reset,trip,route,placing,place,compact,sites,stories,visit,ads,compare,clean,toggleClean,brief}:Props) {
  const root=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),over=useRef<HTMLCanvasElement>(null)
  const [size,resize]=useState<Size>({width:0,height:0})
  const [view,set]=useState<Camera>(defaultCam)
  const [tip,peek]=useState<{id:string;xy:Point;others:number;bubble?:Badge}>()
  const badges=useRef<Badge[]>([])
  const [drag,setDrag]=useState<{end:End;xy:Point}>()
  const queue=useRef(0)
  const camera=useRef(defaultCam)
  const points=useRef(new Map<number,Point>())
  const press=useRef(0)
  const gesture=useRef<{start:Point;moved:boolean;end?:End;offset?:Point}>({start:[0,0],moved:false})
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
  const areas=useMemo(()=>districts(file.data||[],data,skin.shade,bench),[file.data,data,skin.shade,bench])
  const dots=useMemo(()=>prepare(data.dots),[data.dots])
  const pins=useMemo(()=>visiblePins(dots,view,size),[dots,view,size])
  const visible=useMemo(()=>size.width?inFrame(pins,size):data.dots,[size,pins,data.dots])
  const annotations=useMemo(()=>skin.callouts && skin.bubbles==='none' && !clean && !trip && !locked?placeStories(stories,view,size,pins):[],
    [skin.callouts,skin.bubbles,clean,trip,locked,stories,view,size,pins])
  const labels=useMemo(()=>current?annotations.filter(a=>a.x+a.w<size.width-368):annotations,[annotations,current,size.width])
  const pending=useRef<{zip:string;timer:number}>({zip:'',timer:0})
  function stopHover(){
    clearTimeout(pending.current.timer)
    pending.current.timer=0
    pending.current.zip=''
  }
  useEffect(()=>{stopHover();return ()=>{stopHover();clearTimeout(press.current)}},[locked,trip,clean,jump])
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
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>{ro.disconnect();cancelAnimationFrame(queue.current);el.removeEventListener('wheel',wheel)}
  },[zoom])
  const offset=panel && size.width<=800 && size.height>=450 && !clean?Math.round(size.height*.24):0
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
    const box={left:b.left+margin,top:b.top+margin,right:b.right-margin,bottom:b.bottom-margin}
    const whole=fit(jump.points?.length?jump.points:data.dots.map(d=>d.point),size,box,jump.zoom??(jump.drive?13:10.2))
    const next=offset?slide(whole,[0,0],[0,-offset],whole.zoom,size):whole
    if(!old){camera.current=next;set(next)}
    else zoom(next,true)
  },[jump,size,zoom,data,compact,offset])
  useLayoutEffect(()=>{
    if(!canvas.current || !size.width)return
    const c=surface(canvas.current,size)
    const boxes=labels.flatMap(a=>[[a.x+a.w/2,a.y+a.h/2,a.w,a.h],[a.pin[0],a.pin[1],12,12]])
    badges.current=paint(c,view,size,areas,data,pins,skin,saved,ads,boxes,field,drag?undefined:route)
  },[size,view,data,skin,areas,pins,saved,route,drag,ads,labels,field])
  const hot=tip?.id || selected
  const network=skin.lens==='practice'||selected===hot?sites.get(hot):undefined
  useLayoutEffect(()=>{
    if(!over.current || !size.width)return
    const c=surface(over.current,size)
    const area=trip?undefined:areas.find(a=>a.zip===current)
    const pin=pins.find(p=>p.dot.row.id===hot)
    if(compare && compare!==current)highlight(c,view,size,areas.find(a=>a.zip===compare),'#c93286')
    const showRadius=locked && !selected && !compare && !!area && !!data.byZip.get(area.zip)?.region.radius?.ratio && (radius||['flow','balance','reach'].includes(skin.shade))
    highlight(c,view,size,area,skin.day?'#3424c2':'#f3efff',pin,network?.offices,showRadius)
  },[size,areas,current,hot,pins,view,skin.day,skin.shade,trip,network,locked,compare,selected,data,radius])
  function at(p:Point) {
    return areas.find(a=>a.test(...p))?.zip||''
  }
  function down(e:Pointer,end?:End) {
    if(e.button!==0 || !root.current)return
    e.stopPropagation()
    stopHover()
    root.current.setPointerCapture(e.pointerId)
    cancelAnimationFrame(queue.current)
    const xy=moveAt(e,root.current)
    points.current.set(e.pointerId,xy)
    const base=trip && end?f.screen(trip[end].point):xy
    gesture.current={start:xy,moved:points.current.size>1,end,offset:[base[0]-xy[0],base[1]-xy[1]]}
    clearTimeout(press.current)
    // On a crowded phone map, holding anywhere inside a ZIP still reaches
    // the area guide, even when a short tap would pick an office.
    if(!end&&!trip&&e.pointerType==='touch'&&points.current.size===1) {
      const zip=bubbleAt(badges.current,xy)?.zip||at(f.point(xy))
      if(zip)press.current=window.setTimeout(()=>{
        gesture.current.moved=true
        pick(zip,[])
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
      const zip=bubble?.zip||pin?.dot.row.zip||at(f.point(xy))
      if(!locked && !trip && !clean && zip!==(pending.current.timer?pending.current.zip:current)){
        stopHover()
        // Brief dwell: moving across another ZIP toward the guide shouldn't
        // dislodge the last place the reader deliberately inspected.
        if(zip!==current && (zip || !compare))pending.current={zip,timer:window.setTimeout(()=>{
          pending.current.timer=0
          hover(zip)
        },zip?125:420)}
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
    clearTimeout(press.current)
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
    const bubble=bubbleAt(badges.current,xy)
    if(bubble){pick(bubble.zip,[]);return}
    const hits=hit(pins,xy,e.pointerType==='mouse'?(view.zoom<11?4.8:8):view.zoom<10.5?8:12)
    pick(hits[0]?.dot.row.zip||zip,hits.map(p=>p.dot.row.id))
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
      onPointerCancel={e=>{clearTimeout(press.current);points.current.delete(e.pointerId);setDrag(undefined)}}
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
          else if(area)pick(area,[])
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
      <span aria-hidden="true" className="xp-aim"/>
      {trip && (['home','work'] as const).map(end=>{
        if(trip[end].missing)return null
        const [x,y]=drag?.end===end?drag.xy:f.screen(trip[end].point)
        const Icon=end==='home'?Home:BriefcaseBusiness
        return <span key={end} className={'xp-marker xp-'+end} role="img" aria-label={'Drag '+end+' pin'}
          style={{left:x,top:y}} onPointerDown={e=>down(e,end)}><Icon size={18}/></span>
      })}
      {hoverDot && tip && <div className="xp-tip" style={{left:clamp(tip.xy[0]-102,8,size.width-244),top:tip.xy[1]>112?tip.xy[1]-16:tip.xy[1]+17,transform:tip.xy[1]>112?'translateY(-100%)':''}}>
        <strong>{hoverDot.row.name}</strong>
        <span><i style={{background:palette[hoverDot.bin.color][skin.day?1:0]}}/>{hoverDot.bin.label}</span>
        {ads.has(hoverDot.row.id)&&hoverDot.bin.id==='equity'&&<span>Also has a current job ad</span>}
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
    {!clean&&!trip&&brief(visible)}
    <div className="xp-controls xp-glass">
      <button aria-label="Zoom in" title="Zoom in" onClick={()=>bump(1)}><Plus/></button>
      <button aria-label="Zoom out" title="Zoom out" onClick={()=>bump(-1)}><Minus/></button>
      <button aria-label="Show whole region" title="Show whole region" onClick={reset}><LocateFixed/></button>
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
