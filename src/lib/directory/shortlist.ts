'use client'

import { useEffect, useState } from 'react'

const SAVED = 'chi-office-shortlist-v1'
const STAGES = 'chi-office-stages-v1'
export const NOTE_KEY = 'office-notes-v1-'
export const stages = {interested:'Interested',contacted:'Contacted',interview:'Interview',offer:'Offer',closed:'Closed out'} as const
export type Stage = keyof typeof stages
interface Bookmarks { ids:Set<string>; stages:Record<string,Stage> }

const validId = (s:unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(s)
function read():Bookmarks {
  const raw = JSON.parse(localStorage.getItem(SAVED) || '[]')
  const saved = new Set<string>(Array.isArray(raw) ? raw.filter(validId) : [])
  const values:Record<string,Stage> = JSON.parse(localStorage.getItem(STAGES) || '{}') || {}
  return {ids:saved, stages:Object.fromEntries(Object.entries(values).filter(([id,v]) => saved.has(id) && Object.hasOwn(stages,v)))}
}

export function useShortlist() {
  const [saved,set] = useState<Bookmarks>({ids:new Set(),stages:{}})
  const [failed,error] = useState(false)
  const [loaded,ready] = useState(false)
  useEffect(() => {
    function reload(event?:StorageEvent) {
      if (event?.key && event.key !== SAVED && event.key !== STAGES) return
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
      error(false)
    } catch { error(true) }
  }
  function toggle(id:string) {
    const next = {ids:new Set(saved.ids),stages:{...saved.stages}}
    if (next.ids.delete(id)) delete next.stages[id]
    else next.ids.add(id)
    store(next)
  }
  function stage(id:string,value:Stage) {
    if (Object.hasOwn(stages,value)) store({ids:new Set(saved.ids).add(id),stages:{...saved.stages,[id]:value}})
  }
  return {...saved,failed,loaded,toggle,stage}
}
export type Shortlist = ReturnType<typeof useShortlist>
