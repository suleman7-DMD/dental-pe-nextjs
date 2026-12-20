'use client'

import {useMemo,useState} from 'react'
import {BellRing,ChevronRight} from 'lucide-react'
import {displayName} from '@/lib/census/display-name'
import {needsCheck,within} from '@/lib/jobs/board'
import {activities,titles} from '@/lib/jobs/facts'
import {useFinder} from '../opportunities/context'
import {ChangeLines,shortDay} from './evidence'
import {useJobs} from './feed'

// A saved office can have several jobs. Include a new requisition there even
// if it wasn't the one saved. Filters on the map never silence this list.
export function SavedChanges() {
  const {book:{ids},open}=useFinder()
  const {now,events,byId,stale,error,receipt}=useJobs()
  const [more,reveal]=useState(false)
  const recent=useMemo(()=>{
    if(!ids.size) return []
    const seen=new Set<string>()
    return events.filter(e=>ids.has(e.office) && e.kind!=='baseline' && within(e.at,7,now))
      .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
      .flatMap(e=>{
        const pair=byId.get(e.job)
        if(!pair || seen.has(e.job) || pair.listing.ad.office!==e.office) return []
        seen.add(e.job)
        return [{event:e,ad:pair.listing.ad,name:displayName(pair.office)}]
      })
  },[ids,events,byId,now])
  if(!recent.length) return null
  return <section className="jc-saved-changes" aria-label="Recent changes at saved offices">
    <header><BellRing size={15}/>At saved offices <span>Last 7 days</span></header>
    {(stale || error || receipt?.health.problem) && <p>Updates limited. Check the dates below.</p>}
    {recent.slice(0,more?recent.length:2).map(({event:e,ad,name})=>
      <button key={ad.id} className="jc-saved-event" data-verify={needsCheck(e)} onClick={()=>open(e.office,e.job)}>
        <span>
          <span className="jc-event-head">{activities[e.kind]}<time dateTime={e.at}>{shortDay(e.at)}</time></span>
          <strong>{name}</strong>
          {ad.requisition && <small>{titles[ad.title]} · {ad.requisition}</small>}
          <ChangeLines event={e} compact/>
        </span>
        <ChevronRight size={16}/>
      </button>)}
    {recent.length>2 && <button className="of-link" onClick={()=>reveal(!more)}>{more?'Show fewer':'Show all '+recent.length+' roles'}</button>}
  </section>
}
