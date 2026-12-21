'use client'

import {useMemo,useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {screenRoads} from '@/lib/maps/drive-screen'
import {mapIssue,type LiveOffice} from '@/lib/directory/live-directory'
import {getOfficeCoordinates} from '@/lib/utils/directory-visibility'
import type {Point} from '@/lib/explore/model'
import type {Preferences} from '@/lib/opportunities/recommend'
import type {Trip} from '@/lib/explore/drive'
import {defaultSchedule,type Scenario,type Segment} from '@/lib/explore/reach'

/** All exact commute state lives only while this workspace is mounted. */
export function usePlanner(offices:LiveOffice[],prefs:Preferences) {
  const [plan,planTrip]=useState<Trip>()
  const [schedule,update]=useState(defaultSchedule)
  const [reference,hold]=useState<Scenario>()
  const [limits,setLimits]=useState({out:prefs.home?prefs.morning:30,back:prefs.home?prefs.evening:30})
  // Expand the search horizon only when needed. Lowering the threshold
  // immediately reuses the wider screen without another round trip.
  const [floor,expand]=useState(30)
  const horizon=Math.max(floor,Math.ceil(Math.max(limits.out,limits.back)/15)*15)
  function limit(next:typeof limits) {
    expand(horizon)
    setLimits(next)
  }
  const [category,select]=useState<Segment>('leads')
  const [enabled,screen]=useState(false)
  const origin=enabled&&!plan?.home.example?plan?.home.point:undefined
  // A job search can exclude nearby ZIPs. Share a single full screen
  // across workspaces and join its public IDs to the active search.
  const pins=useMemo(()=>enabled?offices.flatMap(o=>{
    const xy=!mapIssue(o)&&getOfficeCoordinates(o)
    return o.location_id&&xy?[{id:o.location_id,pt:[xy.lon,xy.lat] as Point}]:[]
  }).sort((a,b)=>a.id.localeCompare(b.id)):[],[enabled,offices])
  const hash=useMemo(()=>JSON.stringify(pins.map(r=>r.pt)),[pins])
  // Keep pin order attached to this query. A directory edit which moves a
  // practice must invalidate the old times even if the number of pins matches.
  const request=useQuery({
    queryKey:['study-roads',origin,plan?.tolls,horizon,hash],enabled:!!origin&&!!pins.length,
    queryFn:({signal})=>screenRoads({home:origin!,minutes:horizon},pins.map(r=>r.pt),plan!.tolls,signal),
    staleTime:Infinity,gcTime:0,retry:false,structuralSharing:false,
  })
  const times=useMemo(()=>origin&&request.data?
    new Map(pins.map((p,i)=>[p.id,request.data!.pairs[i]])):undefined,[origin,pins,request.data])
  const travel=useMemo(()=>times?{times,...limits}:undefined,[times,limits])
  function clear() {
    screen(false);planTrip(undefined);hold(undefined);select('leads')
  }
  return {plan,planTrip,schedule,update,reference,hold,enabled,screen,limits,limit,horizon,category,select,travel,clear,
    road:request.data,problem:request.isError?request.error.message:'',retry:()=>void request.refetch()}
}
export type Planner=ReturnType<typeof usePlanner>
