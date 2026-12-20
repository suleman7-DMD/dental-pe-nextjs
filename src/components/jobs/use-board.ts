'use client'

import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import type {Preferences,Search} from '@/lib/opportunities/recommend'
import type {Shortlist} from '@/lib/directory/shortlist'
import {calendar,defaultSettings,jobResults,localKey,readSettings,type Settings} from '@/lib/jobs/board'
import {dailyPicks} from '@/lib/jobs/brief'
import {useJobs} from './feed'

export function useBoard(search:Search,prefs:Preferences,book:Shortlist,zip:string) {
  const {pairs,events,now,stale,ready,error,receipt}=useJobs()
  const [settings,set]=useState(defaultSettings)
  const [failed,fail]=useState(false)
  const current=useRef(settings)
  useEffect(()=>{
    function load(event?:StorageEvent) {
      if(event?.key && event.key!==localKey) return
      try {
        current.current=readSettings(localStorage.getItem(localKey))
        set(current.current)
        fail(false)
      } catch {fail(true)}
    }
    load()
    window.addEventListener('storage',load)
    return ()=>window.removeEventListener('storage',load)
  },[])
  const change=useCallback((patch:Partial<Settings>)=>{
    const next={...current.current,...patch}
    current.current=next
    set(next)
    try {localStorage.setItem(localKey,JSON.stringify(next));fail(false)} catch {fail(true)}
  },[])
  const {ids,stages}=book
  const results=useMemo(()=>jobResults(pairs,events,search,prefs,settings,{ids,stages},now,stale,zip),
    [pairs,events,search,prefs,settings,ids,stages,now,stale,zip])
  const count=settings.flags.length+Number(settings.minimum>0)+Number(settings.radius>0)+Number(settings.practice!=='all')
  const clear=()=>change({...defaultSettings,period:settings.period,weights:settings.weights})
  const today=calendar(now)
  const picks=useMemo(()=>dailyPicks(results,settings,now),[results,settings,now])
  const [card,choose]=useState('')
  const position=Math.max(0,picks.findIndex(p=>p.match.ad.id===card))
  const featured=ready && receipt && !error && !stale && !receipt.health.problem?picks[position]?.match:undefined
  return {settings,results,change,failed,count,clear,today,picks,position,choose,featured}
}
export type Board=ReturnType<typeof useBoard>
