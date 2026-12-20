'use client'

import { useEffect, useState } from 'react'

const SAVED = 'chi-office-shortlist-v1'
const STAGES = 'chi-office-stages-v1'
const JOBS = 'chi-saved-job-ids-v1'
export const NOTE_KEY = 'office-notes-v1-'
export const stages = {interested:'Interested',contacted:'Contacted',interview:'Interview',offer:'Offer',closed:'Closed out'} as const
export type Stage = keyof typeof stages
type Roles=Record<string,{ids:string[];auto:boolean}>
interface Bookmarks { ids:Set<string>; stages:Record<string,Stage>; jobs:Roles }

const validId = (s:unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(s)
const validJob = (s:unknown):s is string=>typeof s==='string' && /^job-[0-9a-f]{24}$/.test(s)
export function savedRoles(text:string|null,offices:Set<string>):Roles {
  // Keep a corrupted job selection from hiding legacy office bookmarks.
  try {
    const input:Roles=JSON.parse(text||'{}')
    return Object.fromEntries(Object.entries(input).flatMap(([key,value])=>{
      if(!offices.has(key) || !Array.isArray(value?.ids)) return []
      const ids=[...new Set(value.ids.filter(validJob))]
      return ids.length?[[key,{ids,auto:value.auto===true}]]:[]
    }))
  } catch {return {}}
}
export function toggleRole(book:Bookmarks,id:string,job:string):Bookmarks {
  if(!validJob(job) || !validId(id)) return book
  const ids=new Set(book.ids),jobs={...book.jobs}
  const old=jobs[id]
  const roles=new Set(old?.ids)
  if(!roles.delete(job)) roles.add(job)
  if(roles.size) {
    jobs[id]={ids:[...roles],auto:old?.auto ?? !ids.has(id)}
    ids.add(id)
  } else {
    // Removing the last saved ad must preserve pre-existing office saves
    // and a stage the user already recorded for this office.
    if(old?.auto && !book.stages[id]) ids.delete(id)
    delete jobs[id]
  }
  return {ids,jobs,stages:book.stages}
}
function read():Bookmarks {
  const raw = JSON.parse(localStorage.getItem(SAVED) || '[]')
  const saved = new Set<string>(Array.isArray(raw) ? raw.filter(validId) : [])
  const values:Record<string,Stage> = JSON.parse(localStorage.getItem(STAGES) || '{}') || {}
  return {ids:saved,jobs:savedRoles(localStorage.getItem(JOBS),saved),
    stages:Object.fromEntries(Object.entries(values).filter(([id,v]) => saved.has(id) && Object.hasOwn(stages,v)))}
}

export function useShortlist() {
  const [saved,set] = useState<Bookmarks>({ids:new Set(),stages:{},jobs:{}})
  const [failed,error] = useState(false)
  const [loaded,ready] = useState(false)
  useEffect(() => {
    function reload(event?:StorageEvent) {
      if (event?.key && ![SAVED,STAGES,JOBS].includes(event.key)) return
      try { set(read()); error(false) } catch { error(true) }
      ready(true)
    }
    reload()
    window.addEventListener('storage',reload)
    return () => window.removeEventListener('storage',reload)
  },[])
  function store(next:Bookmarks) {
    set(next)
    try {
      localStorage.setItem(SAVED,JSON.stringify([...next.ids]))
      localStorage.setItem(STAGES,JSON.stringify(next.stages))
      localStorage.setItem(JOBS,JSON.stringify(next.jobs))
      error(false)
    } catch { error(true) }
  }
  function toggle(id:string,job?:string) {
    if(job) return store(toggleRole(saved,id,job))
    const next = {ids:new Set(saved.ids),stages:{...saved.stages},jobs:{...saved.jobs}}
    if (next.ids.delete(id)) {delete next.stages[id];delete next.jobs[id]}
    else next.ids.add(id)
    store(next)
  }
  function stage(id:string,value:Stage) {
    if (Object.hasOwn(stages,value)) store({...saved,ids:new Set(saved.ids).add(id),stages:{...saved.stages,[id]:value}})
  }
  return {...saved,failed,loaded,toggle,stage}
}
export type Shortlist = ReturnType<typeof useShortlist>
