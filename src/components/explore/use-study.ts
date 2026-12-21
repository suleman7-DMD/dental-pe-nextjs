'use client'

import {useMemo,useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {validRoadAreas,intervals,type RoadAreas} from '@/lib/maps/catchment'
import {loadStudy,market,sameSite,type MarketEngine,type Site,type Geography} from '@/lib/explore/study'
import {defaultRange,type Range} from '@/lib/explore/footprint'
import {bandsFrom,compareRoutes,validPairs} from '@/lib/explore/road-check'
import version from '@/lib/explore/market-version.json'
import type {Inventory,Point,Dot} from '@/lib/explore/model'
import type {Index} from '@/lib/opportunities/recommend'

export const geographyQuery={queryKey:['market-geography-v1'],queryFn:loadStudy,staleTime:Infinity,retry:1,structuralSharing:false}
async function outline([lon,lat]:Point,points:Point[]|undefined,signal:AbortSignal) {
  const response=await fetch('/api/catchment',{method:'POST',headers:{'Content-Type':'application/json'},
    cache:'no-store',referrerPolicy:'no-referrer',body:JSON.stringify({lon,lat,points,demand:version.demand}),
    signal:AbortSignal.any([signal,AbortSignal.timeout(32000)])})
  const data=await response.json() as RoadAreas&{error?:string}
  if(!response.ok)throw Error(data.error||'Could not trace a drive. Try moving closer to a public road.')
  if(!validRoadAreas(data)||points&&!validPairs(data,points.length))throw Error('Incomplete road data. Try another point.')
  return {...data,bands:bandsFrom(data.blocks,version.blocks)}
}

function useMeasure(engine:MarketEngine|undefined,site:Site|undefined,range:Range,calculating:boolean,geo:Geography|undefined,dots:Dot[]) {
  const road=range.unit==='min'
  const point=site?.point
  const points=useMemo(()=>road&&dots.length<=5000?dots.map(d=>d.point):undefined,[road,dots])
  const pinKey=useMemo(()=>points&&JSON.stringify(points),[points])
  const request=useQuery({
    queryKey:['site-contours',road?point:null,point&&pinKey],
    queryFn:({signal})=>outline(point!,points,signal),
    enabled:!!engine && road && !!point && !calculating,
    staleTime:Infinity,gcTime:0,retry:false,structuralSharing:false,
  })
  const direction=road?range.direction??'from':'from'
  const contours=direction==='from'?request.data?.features:request.data?.[direction].features
  const contour=road?contours?.find(f=>f.properties.contour===range.value):undefined
  const result=useMemo(()=>{
    if(!engine || !site || road&&(!contour||calculating))return
    return engine.measure({site,range},contour?.geometry)
  },[engine,site,range,road,contour,calculating])
  const check=useMemo(()=>result&&geo&&request.data?compareRoutes(result,dots,request.data.pairs,geo.data,request.data.bands):undefined,
    [result,dots,geo,request.data])
  return {result,check,contours,error:road&&!calculating&&request.isError?request.error.message:'',
    retry:request.refetch,road:road?request.data:undefined}
}

export function useStudy(index:Index,inventory:Inventory,active:boolean) {
  const file=useQuery(geographyQuery)
  const engine=useMemo(()=>file.data&&market(file.data,index,inventory),[file.data,index,inventory])
  const [site,setSite]=useState<Site>()
  const [anchor,setAnchor]=useState<Site>()
  const [range,setRange]=useState<Range>(defaultRange)
  const [moving,drag]=useState(false)
  const current=useMeasure(engine,active?site:undefined,range,moving,file.data,inventory.dots)
  const waiting=!!anchor && !!site && sameSite(site,anchor)
  const reference=useMeasure(engine,active?anchor:undefined,range,false,file.data,inventory.dots)
  const overlap=useMemo(()=>engine && current.result && reference.result && !waiting?
    engine.overlap(reference.result,current.result):undefined,[engine,current.result,reference.result,waiting])
  const rings=useMemo(()=>{
    if(!active || !engine || !site || anchor)return []
    if(range.unit==='min') {
      if(!current.result||!current.contours)return []
      return intervals.map(value=>value===range.value?current.result!:engine.measure(
        {site,range:{...range,value}},current.contours!.find(f=>f.properties.contour===value)!.geometry))
    }
    return [1,3,4,5].map(value=>value===range.value&&range.unit==='mi'&&current.result?
      current.result:engine.measure({site,range:{unit:'mi',value}}))
  },[active,engine,site,anchor,current.result,current.contours,range])

  return {geo:file.data,engine,site,setSite,anchor,setAnchor,range,setRange,waiting,rings,overlap,
    moving,drag,current,reference,failed:file.isError,reload:file.refetch}
}
export type StudyControl=ReturnType<typeof useStudy>
