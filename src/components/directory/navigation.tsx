'use client'

import {Brand} from './brand'

import { Bookmark, ChartNoAxesColumn, CircleHelp, List, Map as MapIcon } from 'lucide-react'
import { number } from '@/lib/directory/markets'

const links = [
  {id:'directory', label:'Directory', icon:List},
  {id:'map', label:'Map', icon:MapIcon},
  {id:'zips',label:'Compare ZIPs',icon:ChartNoAxesColumn},
  {id:'saved',label:'Saved',icon:Bookmark},
] as const
export type View = typeof links[number]['id'] | 'review'
export type Changes = Record<string,string | null>
export function path(search:string, updates:Changes) {
  const params = new URLSearchParams(search)
  for (const [key,value] of Object.entries(updates)) {
    if (value) params.set(key,value)
    else params.delete(key)
  }
  return params.size ? '?' + params.toString() : '?'
}

export function update(changes:Changes, push=false) {
  const next = path(window.location.search,changes)
  const detail = push ? !!changes.office : window.history.state?.officePanel && changes.office !== null
  const state = detail ? {officePanel:true} : null
  if (push) window.history.pushState(state,'',next)
  else window.history.replaceState(state,'',next)
}

export function Navigation({view,saved,go,about}: {
  view:View; saved:number; go:(target:View)=>string; about:()=>void
}) {
  return <header className="dir-header">
    <div className="dir-header-wrap">
      <Brand className="dir-brand"/>
      <nav aria-label="Directory navigation">
        {links.map(({id,label,icon:Icon}) => {
          const url=go(id)
          return <a key={id} href={url} aria-current={id === view ? 'page' : undefined}
            onClick={e => {
              if (e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || e.button !== 0) return
              e.preventDefault()
              if (url !== location.search) window.history.pushState(null,'',url)
              document.getElementById('workspace')?.scrollTo({top:0,behavior:'instant'})
            }}>
            <Icon aria-hidden/><span>{label}</span>
            {id === 'saved' && saved > 0 && <span className="dir-count">{number(saved)}</span>}
          </a>
        })}
      </nav>
      <button className="dir-plain dir-about" onClick={about} aria-label="About the directory"><CircleHelp/><span>About</span></button>
    </div>
  </header>
}
