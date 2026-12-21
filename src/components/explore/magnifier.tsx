'use client'

import {ArrowUpRight,ChevronDown,Move,X} from 'lucide-react'
import {useMemo,useRef,type PointerEvent} from 'react'
import {layers,layerLabel,type PocketLayer} from '@/lib/explore/layers'
import type {MarketEngine} from '@/lib/explore/study'
import type {Point} from '@/lib/explore/model'
import {validPoint} from '@/lib/explore/footprint'
import {clamp,type Size} from '@/lib/explore/viewport'

export function limitGlass(size:Size,pos:Point|undefined,panel:boolean) {
  const tiny=size.width<=800
  const w=!tiny&&panel?size.width-350:size.width
  const h=tiny?size.height-65:size.height
  const r=Math.max(50,Math.min(tiny?112:157,(w-54)/2,(h-100)/2))
  const pad=Math.max(97,r+12)
  const xy:Point=[clamp(pos?.[0]??w*.49,pad,w-pad),clamp(pos?.[1]??h*.48,r+38,h-r-53)]
  return {xy,r}
}

interface Props {
  engine?:MarketEngine;point:Point;kind:PocketLayer;change:(kind:PocketLayer)=>void
  r:number;xy:Point;position:(xy:Point)=>void;close:()=>void;inspect:()=>void
}
export function Magnifier({engine,point,kind,change,r,xy,position,close,inspect}:Props) {
  const drag=useRef<Point>([0,0])
  const source=layers[kind]
  const [lon,lat]=point
  const reading=useMemo(()=>engine&&validPoint([lon,lat])?engine.measure({
    site:{point:[lon,lat],zip:''},range:{unit:'mi',value:3},
  }):undefined,[engine,lon,lat])
  const d=reading?.demand
  const v=!reading||reading.shape.partial?null:kind==='localIncome'?d?.medianIncome?.value:
    kind==='localHomes'?d?.recentHousingPct:kind==='localKids'?d?.under18Pct:
      kind==='localWork'?d?.employment.balance:kind==='localDensity'?reading.density:reading.fragile?null:reading.ratio
  const other=kind==='localSupply'?'localIncome':'localSupply'
  const paired=!reading||reading.shape.partial?null:other==='localIncome'?d?.medianIncome?.value:
    reading.fragile?null:reading.ratio
  const i=v==null?0:clamp(source.stops.filter(t=>t<=v).length-1,0,source.stops.length-2)
  const fraction=v==null?0:clamp((v-source.stops[i])/(source.stops[i+1]-source.stops[i]),0,1)
  function begin(e:PointerEvent<HTMLDivElement>) {
    if(e.button!==0)return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current=[xy[0]-e.clientX,xy[1]-e.clientY]
  }
  return <div className="xp-scope" style={{left:xy[0],top:xy[1],width:r*2,height:r*2}}
    onPointerDown={e=>e.stopPropagation()} onPointerMove={e=>e.stopPropagation()}
    onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape')close()}}
    onPointerUp={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
    <div className="xp-scope-grip" role="group" aria-label="Drag comparison lens. Use arrow keys to move." tabIndex={0}
      onPointerDown={begin} onPointerMove={e=>{
        if(e.currentTarget.hasPointerCapture(e.pointerId))
          position([drag.current[0]+e.clientX,drag.current[1]+e.clientY])
      }}
      onKeyDown={e=>{
        e.stopPropagation()
        const delta:Record<string,Point>={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}
        if(e.key==='Escape'){close();return}
        const move=delta[e.key]
        if(move){e.preventDefault();position([xy[0]+move[0],xy[1]+move[1]])}
      }}>
      <Move size={19}/>
    </div>
    <div className="xp-scope-title xp-glass">
      <label>{source.short}<ChevronDown size={14}/>
        <select aria-label="Comparison layer" value={kind} onChange={e=>change(e.target.value as PocketLayer)}>
          {Object.entries(layers).map(([k,l])=><option key={k} value={k}>{l.name} · 3 mi</option>)}
        </select>
      </label>
      <button aria-label="Close comparison lens" className="xp-icon" onClick={close}><X size={15}/></button>
    </div>
    <button className="xp-scope-read xp-glass" onClick={inspect} disabled={!reading} aria-label="Analyze lens center" title="Analyze lens center">
      <span>{engine?layerLabel(kind,v??null):'Loading…'} <small>· 3 mi</small><ArrowUpRight size={13}/></span>
      {paired!=null&&<em>{other==='localIncome'?'Income ':''}{layerLabel(other,paired)}</em>}
      <i style={{background:'linear-gradient(90deg,'+source.colors.join(',')+')'}}>
        {v!=null&&<b style={{left:100*(i+fraction)/(source.stops.length-1)+'%'}}/>}
      </i>
      <small>{source.labels[0]} <span>{source.labels[2]}</span></small>
    </button>
  </div>
}
