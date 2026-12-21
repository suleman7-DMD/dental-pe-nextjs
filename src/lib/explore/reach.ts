import type {RoadPair,CommuteResult} from '../maps/commute'
import type {Times} from '../opportunities/recommend'
import type {Trip} from './drive'
import type {Dot,AdMap} from './model'
import {mentorship,paths,trainees} from './assessment'

export const segments={leads:'Leads',jobs:'Ads',equity:'Equity',mentor:'Training',saved:'Saved',all:'All'}
export type Segment=keyof typeof segments
export type Limits={out:number;back:number}
export type Within={dot:Dot;out:number;back:number;snap:number;lead:boolean;job:boolean;equity:boolean;mentor:boolean;grad:boolean;saved:boolean}
export const defaultSchedule={out:'07:30',back:'17:00',days:4}
export type Schedule=typeof defaultSchedule
export type Scenario={plan:Trip;route:CommuteResult;schedule:Schedule}

export function inRange(pair:RoadPair|undefined,limits:Limits):pair is [number,number,number] {
  return pair!=null&&pair[0]!=null&&pair[1]!=null&&pair[0]>0&&pair[1]>0&&pair[0]<=limits.out*60&&pair[1]<=limits.back*60
}
export const minutes=(seconds:number)=>Math.ceil(seconds/60)
export const both=(a:number,b:number)=>minutes(a)+' min out · '+minutes(b)+' back'
export function duration(seconds:number) {
  const m=Math.round(Math.abs(seconds)/60)
  return m<60?m+' min':Math.floor(m/60)+'h'+(m%60?' '+m%60+'m':'')
}
export function weekSeconds(route:CommuteResult,days:number) {
  return days*(route.morning.seconds+route.evening.seconds)
}
export function durationDelta(a:Scenario,b:Scenario) {
  const week=weekSeconds(b.route,b.schedule.days)-weekSeconds(a.route,a.schedule.days)
  const month=week*52/12
  return Math.abs(month)<30?'Same monthly driving time':duration(month)+(week<0?' less':' more')+' driving per month'
}
export function reachable(times:Times|undefined,limits:Limits,dots:Dot[],ads:AdMap,book:Set<string>) {
  const output:Record<Segment,Within[]>={all:[],leads:[],jobs:[],equity:[],mentor:[],saved:[]}
  let unavailable=0,unsnapped=0,same=0
  if(times)for(const dot of dots) {
    const r=dot.row,pair=times.get(r.id)
    if(!pair)unsnapped++
    else if(pair[0]==null||pair[1]==null)unavailable++
    else if(!pair[0]||!pair[1])same++
    if(!inRange(pair,limits))continue
    const job=ads.has(r.id),equity=paths(r,ads),grad=trainees(r,ads),mentor=mentorship(r,ads),saved=book.has(r.id)
    output.all.push({dot,out:pair[0],back:pair[1],snap:pair[2],job,equity,grad,mentor,saved,lead:job||equity||mentor||grad||saved})
  }
  output.all.sort((a,b)=>a.out+a.back-b.out-b.back||a.dot.row.id.localeCompare(b.dot.row.id))
  for(const v of output.all) {
    if(v.lead)output.leads.push(v)
    if(v.job)output.jobs.push(v)
    if(v.equity)output.equity.push(v)
    if(v.mentor||v.grad)output.mentor.push(v)
    if(v.saved)output.saved.push(v)
  }
  return {output,unavailable,unsnapped,same}
}
