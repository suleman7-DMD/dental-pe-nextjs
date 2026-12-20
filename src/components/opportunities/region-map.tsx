'use client'

import 'maplibre-gl/dist/maplibre-gl.css'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import type {Map as MapLibre, MapMouseEvent, GeoJSONSource} from 'maplibre-gl'
import {ArrowLeft, BriefcaseBusiness, ChevronRight, Expand, Home, LocateFixed, Minus, Plus, Shrink, SlidersHorizontal, X} from 'lucide-react'
import {BookmarkButton} from '../directory/office-list'
import {titles} from '@/lib/jobs/facts'
import {jobGeography} from '@/lib/jobs/map'
import {loadBasemap} from '@/lib/maps/basemap'
import {center, circleShape} from '@/lib/opportunities/geography'
import type {MapData, Theme} from '@/lib/opportunities/colors'
import {L, createLayers, mapStyle, paintAreas, placeTag, type Box} from '@/lib/opportunities/map-layers'
import {number} from '@/lib/directory/markets'
import {estimated} from '@/lib/directory/edition'
import {useFinder} from './context'
import {Legend} from './map-keys'
import {RegionalPreview} from './regional-preview'
import {officeReason, driveLabel} from './office'

interface Props {
  theme:Theme
  data:MapData
  zip:string
  wide:boolean
  toggle:()=>void
  click:(ids:string[])=>void
  focusId:string
  focusKey:number
  focusJob?:string
  clearFocus:()=>void
  selection:string
}
interface Tag {
  label:string; zip:string; point:[number,number]; rank?:number; home?:boolean
  featured?:{office:string;job:string;name:string}; offices?:number
}
interface Hover {id:string; value?:string; x:number; y:number}
function transition() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420
}
function configureGestures(map:MapLibre,wide:boolean) {
  const compact=!wide && matchMedia('(max-width: 800px)').matches
  // The small inline map must let one-finger swipes scroll the results.
  if (compact) {
    map.dragPan.disable();map.scrollZoom.disable();map.touchZoomRotate.disable();map.doubleClickZoom.disable()
    map.getContainer().querySelector<HTMLElement>('.maplibregl-compact-show .maplibregl-ctrl-attrib-button')?.click()
  } else {
    map.dragPan.enable();map.scrollZoom.enable();map.touchZoomRotate.enable();map.touchZoomRotate.disableRotation();map.doubleClickZoom.enable()
  }
}
function fit(map:MapLibre, zip:string, focus:string, animated:boolean, ctx:ReturnType<typeof useFinder>, supply:boolean, region=false) {
  const {index,search,prefs,hiring,board}=ctx
  const area=index.byZip.get(zip)
  const point=index.byId.get(focus)?.point
  const duration=animated ? transition() : 0
  if (point) {map.easeTo({center:point,zoom:15.6,duration});return}
  const box=map.getContainer()
  const small=box.clientHeight<310
  const padding=small && hiring ? {left:20,right:30,bottom:12,top:12} : small ? {left:28,right:48,bottom:27,top:26} :
    {left:Math.min(72,box.clientWidth/9),right:Math.min(74,box.clientWidth/8),top:50,bottom:44}
  const home=center(prefs.home)
  const jobPoints=hiring ? [...board.results.offices.values()].flatMap(rows=>rows[0].fit.row.point?[rows[0].fit.row.point]:[]) : []
  const xy:number[][] = area ? area.offices.flatMap(row => row.point ? [row.point] : []) :
    !region && jobPoints.length ? jobPoints :
    !region && !hiring && small && search.picks.length ? search.picks.flatMap(r=>center(r.zip)?[center(r.zip)!]:[]) :
    !region && search.matches.length && (home || prefs.rules.length || prefs.setting !== 'all' || prefs.minIncome || prefs.maxIncome)
      ? search.matches.flatMap(({row})=>row.point?[row.point]:[]) : index.rows.flatMap(row => row.point ? [row.point] : [])
  if (home && !area) xy.push(home)
  const featured=board.featured && (!prefs.matchesOnly || search.matches.some(f=>f.row.id===board.featured?.ad.office))
    ? board.featured.fit.row.point : undefined
  if (!area && !region && small && !hiring && !ctx.preview && prefs.goal==='job' && featured) xy.push(featured)
  if (hiring && !region && !area && board.settings.radius) {
    const ring=circleShape(board.settings.centerZip||prefs.home,board.settings.radius).features[0]
    if(ring) xy.push(...ring.geometry.coordinates[0])
  }
  if (area && supply && search.byZip.get(area.zip)?.radius) xy.push(...circleShape(area.zip).features[0].geometry.coordinates[0])
  const b=area?.market.bounds
  if (b) xy.push([b[0],b[1]],[b[2],b[3]])
  if (!xy.length) return
  const lon=xy.map(p=>p[0]),lat=xy.map(p=>p[1])
  const west=Math.min(...lon),east=Math.max(...lon),south=Math.min(...lat),north=Math.max(...lat)
  if (west===east && north===south) {map.easeTo({center:[west,north],zoom:area||hiring?12:8.7,duration});return}
  map.fitBounds([[west,south],[east,north]],{padding,maxZoom:area?14:hiring && jobPoints.length<=5 && !region?11.6:small?8.65:10,duration})
}

function Tags({map, tags, pick, active, highlighted,adPins}: {map:MapLibre; tags:Tag[]; pick:(t:Tag)=>void; active:string; highlighted:string;adPins:[number,number][]}) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node=root.current
    if (!node) return
    const update=()=>{
      const w=node.clientWidth,h=node.clientHeight,small=h<310
      const boxes:Box[]=small ? [{left:w-50,top:0,width:50,height:46}] :
        [{left:w-66,top:0,width:66,height:205},{left:0,top:h-105,width:Math.min(520,w),height:105}]
      if (node.closest('[data-wide=true]')) boxes.push({left:0,top:0,width:116,height:64})
      const action=node.closest('.of-map')?.querySelector<HTMLElement>('.jc-map-action')
      if (action?.offsetWidth) boxes.push({left:action.offsetLeft,top:0,width:action.offsetWidth+8,height:action.offsetTop+action.offsetHeight+6})
      const bounds={left:8,top:small?6:12,width:w-16,height:h-(small ? 24 : 50)}
      const anchors=tags.map(t=>map.project(t.point))
      const obstacles=anchors.map(p=>({left:p.x-5,top:p.y-5,width:10,height:10}))
      // The closest ad can be directly under the home label. Keep those
      // small targets visible and tappable throughout a pan or zoom.
      for(const point of adPins) {
        const p=map.project(point)
        if(p.x>=0 && p.x<w && p.y>=0 && p.y<h) boxes.push({left:p.x-9,top:p.y-9,width:18,height:18})
      }
      const order = tags.map((tag,i)=>({tag,i}))
      if (small) order.sort((a,b)=>Number(!!b.tag.featured)-Number(!!a.tag.featured) || Number(!!a.tag.home)-Number(!!b.tag.home) ||
        Math.abs(anchors[b.i].y-h/2)-Math.abs(anchors[a.i].y-h/2))
      order.forEach(({tag,i}) => {
        const marker=node.children[i] as HTMLElement
        const button=marker.querySelector('button')!
        const line=marker.querySelector('i')!
        const p=anchors[i]
        if (p.x<0 || p.y<0 || p.x>w || p.y>h || (small && tag.offices) || (!tag.home && map.getZoom()>11.3)) {
          marker.style.visibility='hidden';marker.style.display='none';return
        }
        marker.style.display=''
        const size={width:button.offsetWidth,height:button.offsetHeight}
        const b=placeTag(p,size,bounds,[...boxes,...obstacles],small) || (!tag.offices && placeTag(p,size,bounds,[...boxes],small))
        if (!b) {marker.style.visibility='hidden';marker.style.display='none';return}
        boxes.push(b)
        const dx=b.left+b.width/2-p.x,dy=b.top+b.height/2-p.y
        marker.style.visibility='visible'
        marker.style.left=p.x+'px'
        marker.style.top=p.y+'px'
        line.style.width=Math.hypot(dx,dy)+'px'
        line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
        button.style.transform='translate('+(b.left-p.x)+'px,'+(b.top-p.y)+'px)'
      })
    }
    update()
    map.on('move',update)
    const resize=new ResizeObserver(update)
    resize.observe(node)
    return () => {map.off('move',update);resize.disconnect()}
  },[map,tags,adPins])
  return <div ref={root} className="of-tags">
    {tags.map(t => <div key={t.featured?.job || (t.home?'home':'area')+t.zip} className="of-tag" data-home={t.home}
      data-pick={!!t.featured} data-offices={t.offices}
      data-active={t.home || active === t.zip || highlighted === t.zip || (!highlighted && !active && t.rank === 1)}>
      <i/><button onClick={() => pick(t)} aria-label={t.featured?'Featured ad at '+t.featured.name:t.home ? 'Edit home '+t.zip :
        'Explore '+t.label+' '+t.zip+(t.offices?', '+t.offices+' offices with ads':'')}>
        {t.home ? <Home size={15}/> : t.featured?<BriefcaseBusiness size={15}/>:t.rank && <b>{t.rank}</b>}{t.label}
        {!!t.offices && <small>{t.offices} offices</small>}
      </button>
    </div>)}
  </div>
}

export function RegionMap(props: Props) {
  const {theme,data,zip,wide,toggle,focusId,focusKey,selection,click}=props
  const ctx=useFinder()
  const {search:base,index,hover,prefs,book,selectArea,show,hiring,board,jobView}=ctx
  const search=useMemo(()=>hiring?jobGeography(base,board.results):base,[base,hiring,board.results])
  const radius=hiring?board.settings.radius:0
  const origin=hiring?board.settings.centerZip || prefs.home:prefs.home
  const featured=!hiring && !zip && !ctx.preview && prefs.goal==='job' && !focusId &&
    (!prefs.matchesOnly || search.matches.some(f=>f.row.id===board.featured?.ad.office)) ? board.featured:undefined
  const [map,setMap]=useState<MapLibre>()
  const [paintedTheme,painted]=useState<Theme>()
  const [failed,fail]=useState(false)
  const [reduced,reduce]=useState(false)
  const [hoverInfo,describe]=useState<Hover>()
  const host=useRef<HTMLDivElement>(null)
  const latest=useRef({props,ctx})
  const manual=useRef(false)
  const adPins=useMemo(()=>hiring?[...board.results.offices.values()].flatMap(matches=>{
    const point=matches[0].fit.row.point
    return point?[point]:[]
  }):[],[hiring,board.results.offices])
  const tags=useMemo(()=>{
    const results=zip ? search.results.filter(r=>r.zip===zip) : search.picks.length ? search.picks : search.unranked
    const a:Tag[]=results.flatMap((r,i)=>{
      const pt=center(r.zip)
      return pt ? [{point:pt,rank:zip || !search.picks.length?undefined:i+1,label:r.name.split(' / ')[0],zip:r.zip}] : []
    })
    const home=center(prefs.home)
    if (home) a.unshift({label:prefs.home,zip:prefs.home,point:home,home:true})
    if(featured?.fit.row.point) {
      const {ad,office,fit}=featured
      a.unshift({label:office.city || fit.row.zip,zip:fit.row.zip,point:featured.fit.row.point,
        featured:{office:ad.office,job:ad.id,name:fit.row.name}})
    }
    if(hiring && !zip && !focusId) {
      const groups=search.results.filter(r=>r.matches.length>=2)
        .sort((a,b)=>b.matches.length-a.matches.length || a.name.localeCompare(b.name))
      for(const r of groups.slice(0,4)) {
        const point=center(r.zip)
        if(point) a.push({point,label:r.name.split(' / ')[0],zip:r.zip,offices:r.matches.length})
      }
    }
    return a
  },[search,prefs.home,zip,featured,hiring,focusId])
  useEffect(()=>{latest.current={props,ctx}})
  useEffect(()=>{
    const el=host.current
    if (!el) return
    let instance:MapLibre | undefined
    let cancelled=false
    let observer:ResizeObserver | undefined
    let hovered=''
    async function start() {
      const [lib,{style,reduced}]=await Promise.all([import('maplibre-gl'),loadBasemap()])
      if (!el || cancelled) return
      reduce(reduced)
      const m=new lib.Map({container:el,style:mapStyle(style),center:[-87.97,41.81],zoom:8.6,minZoom:5,maxZoom:18.5,
        renderWorldCopies:false, dragRotate:false, pitchWithRotate:false, touchPitch:false, attributionControl:false,
        maxBounds:[[-91.9,39.6],[-84.2,44.3]], fadeDuration:120})
      instance=m
      m.touchZoomRotate.disableRotation()
      m.addControl(new lib.AttributionControl({compact:true}),'bottom-right')
      m.on('error',e=>{
        if (cancelled) return
        if (/openfreemap|tile|sprite|glyph/i.test(e.error?.message || '')) reduce(true)
      })
      const resetHover=()=>{
        if (hovered) latest.current.ctx.setHover('')
        hovered=''
        describe(undefined)
        m.getCanvas().style.cursor=''
      }
      const hits=(e:MapMouseEvent)=>{
        const layers=[L.hit,L.fill,...(m.getLayer(L.names) ? [L.names] : [])]
        const features=m.queryRenderedFeatures(e.point,{layers})
        const pins=features.filter(f=>f.layer.id!==L.fill).map(f => {
          const point=(f.geometry as GeoJSON.Point).coordinates
          const px=m.project([point[0],point[1]])
          return {id:f.properties.id as string, distance:Math.hypot(e.point.x-px.x,e.point.y-px.y),value:f.properties.value as string}
        }).sort((a,b)=>a.distance-b.distance)
        return {pins,area:features.find(f=>f.layer.id===L.fill)?.properties.zip as string|undefined}
      }
      m.on('load',()=>{
        if (cancelled) return
        createLayers(m,latest.current.props.data)
        const {props:p,ctx:c}=latest.current
        fit(m,p.zip,p.focusId,false,c,p.theme==='supply')
        // Keep the local preview through the first frame of the office
        // source. The initial map load event only guarantees the basemap.
        const painted=()=>{
          if (cancelled || !m.isSourceLoaded('office-points')) return
          m.off('render',painted)
          setMap(m)
        }
        m.on('render',painted)
        m.on('mousemove',e=>{
          if (!matchMedia('(hover: hover)').matches || m.isMoving()) return
          const {pins,area}=hits(e)
          const id=pins[0]?.id || area
          if (!id) {if (hovered) resetHover();return}
          if (hovered!==id) {
            hovered=id
            latest.current.ctx.setHover(id)
            describe({id,value:pins[0]?.value,x:e.point.x,y:e.point.y})
          }
          m.getCanvas().style.cursor='pointer'
        })
        m.on('mouseout',resetHover)
        m.on('movestart',e=>{if (e.originalEvent) manual.current=true;resetHover()})
        m.on('click',e=>{
          resetHover()
          const {pins,area}=hits(e)
          if (pins.length) {
            const ids=new Set(pins.filter(p => p.distance <= pins[0].distance+(e.originalEvent.type==='touchend'?5:2)).map(p=>p.id))
            latest.current.props.click([...ids])
          } else if (area) latest.current.ctx.selectArea(area)
        })
      })
      let compact=matchMedia('(max-width: 800px)').matches
      observer=new ResizeObserver(()=>{
        if (cancelled) return
        const {props:p,ctx:c}=latest.current
        m.resize()
        const next=matchMedia('(max-width: 800px)').matches
        if (compact!==next) {
          compact=next
          configureGestures(m,p.wide)
          manual.current=false
        }
        if (!manual.current && m.getLayer(L.dot)) fit(m,p.zip,p.focusId,false,c,p.theme==='supply')
      })
      observer.observe(el)
    }
    start().catch(()=>{if (!cancelled) fail(true)})
    const timeout=setTimeout(()=>{if (!cancelled && !instance?.getLayer(L.dot)) fail(true)},11000)
    return ()=>{cancelled=true;clearTimeout(timeout);observer?.disconnect();instance?.remove()}
  },[])
  const frame = (hiring?'jobs-'+[...board.results.offices.keys()].sort().join(',')+radius+origin:search.picks.map(r=>r.zip).join(',')) + ':' + prefs.home + ':' + (theme==='supply')
  const compactPick=featured?.ad.id
  useEffect(()=>{
    if(map && compactPick && !wide && map.getContainer().clientHeight<310) {
      fit(map,'','',false,latest.current.ctx,false)
    }
  },[map,compactPick,wide])
  useEffect(()=>{
    if (!map) return
    configureGestures(map,wide)
    manual.current=false
    map.resize()
    fit(map,zip,focusId,false,latest.current.ctx,latest.current.props.theme==='supply')
  },[map,wide,zip,focusId,focusKey,frame])
  useEffect(()=>{
    if (!map) return
    const points=map.getSource('office-points') as GeoJSONSource
    const done=()=>{
      if(!map.isSourceLoaded('office-points')) return
      map.off('render',done)
      painted(theme)
    }
    points.setData(data.dots)
    map.on('render',done)
    return ()=>{map.off('render',done)}
  },[map,data,theme])
  useEffect(()=>{
    if (map) paintAreas(map,search,theme==='supply',zip,hiring?{zip:origin,radius}:undefined)
  },[map,search,theme,zip,hiring,radius,origin])
  useEffect(()=>{
    if (map) map.setFilter(L.saved,['in',['get','id'],['literal',[...book.ids]]])
  },[map,book.ids])
  useEffect(()=>{
    if (!map) return
    map.setFilter(L.focus,['==',['get','id'],selection || hover || focusId || ''])
    map.setFilter(L.selected,['in',['get','zip'],['literal',index.byZip.has(hover)?[hover]:zip?[zip]:search.picks.map(r=>r.zip)]])
  },[map,hover,selection,focusId,zip,search,index])
  const pick=useCallback((t:Tag)=>{
    if(t.featured) latest.current.ctx.open(t.featured.office,t.featured.job)
    else if(t.home) show('drive')
    else selectArea(t.zip)
  },[show,selectArea])
  const info=hoverInfo && hover===hoverInfo.id && !selection ? hoverInfo : null
  const office=info && search.byId.get(info.id)
  const area=info && search.byZip.get(info.id)
  const pins=hiring && focusId?board.results.offices.get(focusId):undefined
  const lead=pins?.find(m=>m.ad.id===props.focusJob) || pins?.[0]
  const reset=()=>{
    if(lead) props.clearFocus()
    else if (map) fit(map,'','',true,ctx,theme==='supply',true)
  }
  return <section className="of-map" aria-label="Opportunity map" data-loaded={!!map} data-mapped-count={data.dots.features.length} data-theme={theme}>
    <div ref={host} className="of-map-host"/>
    {(!map || paintedTheme!==theme) && <RegionalPreview active={zip} home={prefs.home} offline={failed} supply={theme==='supply'} data={data} search={search} click={click} select={selectArea} featured={featured}/>}
    {map && paintedTheme===theme && <Tags map={map} tags={tags} adPins={adPins} pick={pick} active={zip} highlighted={index.byZip.has(hover)?hover:''}/>}
    {map && reduced && <span className="of-reduced">Street detail limited</span>}
    {theme==='supply' && zip && search.byZip.get(zip)?.radius && <span className="of-radius">4-mile circle</span>}
    <div className="of-map-tools">
      <button title={wide?'Return to results':'Expand map'} aria-label={wide?'Return to results':'Expand map'} onClick={toggle}>
        {wide ? <Shrink size={18}/> : <Expand size={18}/>}<span>{wide?'Results':'Expand'}</span>
      </button>
      {map && <>
        <button title="Show region" aria-label="Show region" onClick={reset}><LocateFixed size={19}/></button>
        <div><button title="Zoom in" aria-label="Zoom in" onClick={()=>{manual.current=true;map.zoomIn()}}><Plus size={20}/></button>
          <button title="Zoom out" aria-label="Zoom out" onClick={()=>{manual.current=true;map.zoomOut()}}><Minus size={20}/></button></div>
      </>}
    </div>
    {wide && <button className="of-map-return" onClick={toggle}><ArrowLeft size={16}/>Results</button>}
    {prefs.goal==='job' && <button className="jc-map-action" aria-label={hiring?'Refine hiring map':'Hiring Now'}
      onClick={()=>hiring?show('job-filters'):jobView(true)}>
      {hiring?<SlidersHorizontal size={15}/>:<BriefcaseBusiness size={15}/>} Hiring Now{hiring && ' · '+board.results.offices.size}
      {!hiring && !!board.results.offices.size && <b>{board.results.offices.size}</b>}
    </button>}
    <Legend theme={theme} data={data}/>
    {lead && <div className="jc-map-lead">
      <button className="jc-map-office" onClick={()=>ctx.open(focusId,lead.ad.id)}>
        <strong>{lead.fit.row.name} <ChevronRight size={15}/></strong>
        <span>{lead.office.address} · {lead.office.city} {lead.fit.row.zip}</span>
        <span>{titles[lead.ad.title]}{lead.ad.requisition && ' · '+lead.ad.requisition}
          {lead.fit.drive && ' · '+driveLabel(lead.fit.drive)}{estimated(lead.office)?' · Estimated pin':''}</span>
      </button>
      <BookmarkButton book={book} id={focusId} job={lead.ad.id} name={lead.fit.row.name}/>
      <button className="dir-icon" onClick={props.clearFocus} aria-label="Clear map selection"><X size={18}/></button>
    </div>}
    {info && map && <div className="of-map-tooltip" style={{left:Math.max(5,Math.min(map.getContainer().clientWidth-255,info.x-125)),
      top:info.y>145?info.y-16:info.y+18,transform:info.y>145?'translateY(-100%)':undefined}}>
      {office && <><small>{info.value}{estimated(office.row.office) ? ' · Estimated pin' : ''}</small><strong>{office.row.name}</strong>
        <span>{office.row.office.address} · {office.row.zip}</span>
        <span>{office.drive ? driveLabel(office.drive) : officeReason(office,prefs)}</span></>}
      {area && <><strong>{area.name} · {area.zip}</strong><span>{area.matches.length} {hiring?'with ads':'matches'} · {area.offices.length} listed</span>
        <span>{area.market.residents ? number(area.market.residents)+' residents per office' : 'Supply unknown'}</span></>}
    </div>}
    <p className="sr-only">{number(data.dots.features.length)} mapped offices. {data.missing} unmapped. {data.hint}</p>
  </section>
}
