'use client'

import {useMemo,useState} from 'react'
import {ArrowUpRight,CarFront,ChevronDown,MapPin} from 'lucide-react'
import {both,duration,inRange} from '@/lib/explore/reach'
import {useFinder} from './context'

/** An optional view on the current results. Never rewrite a saved ZIP
 * preference or treat an unknown drive as meeting the user's limits. */
export function DriveMatches({zip}:{zip:string}) {
  const {hiring,board,planner,search,prefs,investigate,open}=useFinder()
  const {limits,travel,problem,schedule}=planner
  const [limit,more]=useState(4)
  const list=useMemo(()=>travel?search.matches.flatMap(({row})=>{
    const pair=travel.times.get(row.id)
    if(!inRange(pair,travel)||zip&&row.zip!==zip||hiring&&!board.results.offices.has(row.id))return []
    const [out,back]=pair
    return [{row,out,back}]
  }).sort((a,b)=>a.out+a.back-b.out-b.back):[],[travel,search,zip,hiring,board.results.offices])
  return <details className="of-drive-matches">
    <summary><CarFront size={17}/><span>{problem?'Check your home pin':travel?list.length+' matches within both drives':'Checking drives from your pin…'}
      <small>Home pin · {limits.out} min out · {limits.back} back</small></span><ChevronDown size={15}/></summary>
    <div>
      {problem?<p>{problem}</p>:<p>Shortest round trips among current results. {prefs.home&&'Saved ZIP limits still apply. '}
        {schedule.days} days a week · Static roads without traffic.</p>}
      {list.slice(0,limit).map(({row,out,back})=><div key={row.id}>
        <button onClick={()=>open(row.id)}><strong>{row.name}</strong>
          <small>{both(out,back)} · {duration(schedule.days*(out+back))} / wk</small></button>
        <button className="of-link" aria-label={'Drive to '+row.name} onClick={()=>investigate(row.id,'drive')}><CarFront size={17}/></button>
      </div>)}
      {list.length>limit&&<button className="of-link" onClick={()=>more(limit+8)}>Show more</button>}
      <div><button className="of-link" onClick={()=>investigate('','reach')}><MapPin size={14}/>Edit pin & limits <ArrowUpRight size={14}/></button>
        <button className="of-link" onClick={()=>planner.clear()}>Clear pin</button></div>
    </div>
  </details>
}
