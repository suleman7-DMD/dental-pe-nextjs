import {commuteArrival,type CommuteResult} from '../maps/commute'
import {center,distanceMiles} from '../opportunities/geography'
import type {Dot,Point} from './model'

export type End='home'|'work'
export type Stop={point:Point;label:string;office?:string}
export type Trip={home:Stop;work:Stop;tolls:boolean}
export function destination(dot:Dot):Stop {
  return {point:dot.point,label:dot.row.name,office:dot.row.id}
}
export function sampleTrip(dots:Dot[],zip:string,tolls:boolean,office?:Dot):Trip|undefined {
  const origin=center(zip)
  if(!dots.length || !origin) return
  // An example drive with enough distance to see both pins. No assumption
  // about the user's address or the selected office's hiring status.
  const gap=(dot:Dot)=>Math.abs(distanceMiles(dot.point,origin)-6)+(dot.row.strong?0:2)
  const work=office||dots.reduce((a,b)=>gap(a)<gap(b)?a:b)
  return {home:{point:origin,label:'ZIP '+zip+' center'},work:destination(work),tolls}
}
export function clock(departure:string,seconds:number) {
  if(!/^\d{2}:\d{2}$/.test(departure)) return '—'
  const [h,m]=departure.split(':').map(Number)
  return commuteArrival(h,m,seconds)+(h*60+m+Math.round(seconds/60)>=1440?' +1d':'')
}
export function totals(trip:CommuteResult,days:number) {
  const day=trip.morning.seconds+trip.evening.seconds,week=day*days
  return [day,week,week*52/12].map(t=>{
    const minutes=Math.round(t/60)
    return minutes<60?minutes+' min':Math.floor(minutes/60)+'h'+(minutes%60?' '+(minutes%60)+'m':'')
  })
}
export async function roads(trip:Trip,signal:AbortSignal):Promise<CommuteResult> {
  const [a,b]=trip.home.point,[x,y]=trip.work.point
  const response=await fetch('/api/commute',{method:'POST',cache:'no-store',referrerPolicy:'no-referrer',
    signal:AbortSignal.any([signal,AbortSignal.timeout(32000)]),
    body:new URLSearchParams({homeLon:String(a),homeLat:String(b),workLon:String(x),workLat:String(y),weekday:'2',avoidTolls:String(trip.tolls)})})
  const data=await response.json() as CommuteResult & {error?:string}
  if(!response.ok) throw Error(data.error || 'Couldn’t estimate the drive. Try moving a pin to a road.')
  if(![data.morning,data.evening].every(l=>l?.geometry?.type==='LineString' && l.geometry.coordinates?.length && Number.isFinite(l.seconds))) {
    throw Error('Incomplete drive estimate. Try again.')
  }
  return data
}
