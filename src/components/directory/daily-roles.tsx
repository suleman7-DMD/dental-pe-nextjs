'use client'

import {useEffect, useMemo, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {adSource, linkAds, parseFeed, type DailyAd, type DailyFeed} from '@/lib/directory/daily-jobs'
import type {LiveOffice} from '@/lib/directory/live-directory'
import styles from './daily-roles.module.css'

const times=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'})
const money=new Intl.NumberFormat('en-US',{currency:'USD',style:'currency',maximumFractionDigits:0})
const changes={posted:'New posting',found:'Newly found',changed:'Updated terms',refreshed:'Refreshed',reopened:'Reopened',unknown:'',unchanged:''}
const shifts={full:'Full-time',part:'Part-time',either:'Full or part-time',contract:'Contract',unspecified:''}
const filters=['All','Class of 2027','New grads','Changes'] as const
type Filter=typeof filters[number]
type Pair=Awaited<ReturnType<typeof linkAds>>[number]
function includes(ad:DailyAd,f:Filter) {
  return f==='All' || (f==='Class of 2027' && ad.timing==='class2027') ||
    (f==='New grads' && ad.newGrads) || (f==='Changes' && !!changes[ad.change])
}

function Facts({ad}:{ad:DailyAd}) {
  const [label,url]=adSource(ad.source)!
  const pay=ad.advertised
  const details=[changes[ad.change],shifts[ad.schedule],ad.posted?'Posted '+ad.posted:'Undated']
  return <div className={styles.facts}>
    <strong>{ad.timing==='class2027'?'Class of 2027 named':ad.timing==='discussion'?'2027 discussion invited':'2027 timing unconfirmed'}</strong>
    <span>{ad.newGrads?'New grads welcome':'New grad eligibility unconfirmed'}</span>
    <span>{details.filter(Boolean).join(' · ')}</span>
    {pay && <span>{money.format(pay[0])}–{money.format(pay[1])}/{pay[2]} advertised. Confirm guaranteed pay.</span>}
    {url ? <a href={url} target="_blank" rel="noreferrer">{label} ↗</a> : <span>{label}</span>}
  </div>
}

async function getFeed({signal}:{signal:AbortSignal}) {
  const res=await fetch('/api/daily-roles',{signal,referrerPolicy:'no-referrer'})
  if (!res.ok) throw Error('Unavailable')
  return parseFeed(await res.json())
}

export function DailyRoles({offices,open}:{offices:LiveOffice[];open?:(id:string)=>void}) {
  const {data,isError}=useQuery({queryKey:['daily-roles-v1'],queryFn:getFeed,
    staleTime:60000,refetchInterval:300000,refetchOnWindowFocus:true,retry:1})
  const [filter,choose]=useState<Filter>('All')
  // Directory polling replaces the array even when an edition is unchanged.
  // Preserve the open disclosure while hiding stale matches immediately on edits.
  const signature=useMemo(()=>{
    if (!data) return ''
    const ids=new Set(data.jobs.map(a=>a.office))
    return JSON.stringify(offices.filter(p=>p.location_id && ids.has(p.location_id))
      .map(p=>[p.location_id,p.practice_name,p.address,p.city,p.state,p.zip,p.phone,p.website,p.proof?.grade,!!p.archive]))
  },[offices,data])
  const [linked,setLinked]=useState<{data:DailyFeed; signature:string; rows:Pair[]|null}>()
  const [now,tick]=useState(()=>Date.now())
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),60000)
    return ()=>clearInterval(timer)
  },[])
  useEffect(()=>{
    if(!data || (linked?.signature===signature && linked.data===data)) return
    let active=true
    linkAds(data,offices).then(rows=>{
      if(active) setLinked({data,signature,rows})
    }).catch(()=>{if(active) setLinked({data,signature,rows:null})})
    return ()=>{active=false}
  },[data,offices,signature,linked])
  const pairs=linked?.data===data && linked?.signature===signature ? linked?.rows : undefined
  const sorted=useMemo(()=>pairs?.slice().sort((x,y)=>
    Number(!!changes[y.ad.change])-Number(!!changes[x.ad.change]) ||
    Number(y.ad.timing==='class2027')-Number(x.ad.timing==='class2027') ||
    Number(y.ad.newGrads)-Number(x.ad.newGrads) ||
    (y.ad.posted??'').localeCompare(x.ad.posted??'') ||
    (x.office.city??'').localeCompare(y.office.city??'')),[pairs])
  if ((!data && isError) || pairs===null) return open?<p role="status">Daily job checks unavailable. Directory leads are listed below.</p>:null
  if (!data || !sorted) return open?<p role="status">Checking recent dentist ads…</p>:null
  if (!open && !sorted.length) return null
  const stale=isError || now-Date.parse(data.checkedAt)>36*3600000
  const note=<p className={styles.note}>{stale && <b>Refresh overdue or unavailable. </b>}
    Checked {times.format(Date.parse(data.checkedAt))}. Confirm the opening and start date with the office.</p>
  if (!open) return <section className={'dir-section '+styles.box}>
    <h3>Dentist ads{stale?' · Last known':''}</h3>{note}
    {sorted.map(({ad})=><Facts key={ad.source} ad={ad}/>)}
    <p className={styles.note}>Office notes below may describe a different source or an earlier check.</p>
  </section>
  const shown=sorted.filter(({ad})=>includes(ad,filter))
  const count=(f:Filter)=>sorted.filter(({ad})=>includes(ad,f)).length
  return <section className={styles.box}>
    <h3>{stale?'Last known ads':'Daily job checks'}</h3>
    {note}
    <details>
      <summary>{sorted.length} ads in your results · {count('Class of 2027')} name 2027 · {count('Changes')} updates</summary>
      <p className={styles.note}>Filters overlap. An office can appear in both lists. A missing ad doesn’t prove hiring ended.</p>
      <div className="of-choices" role="group" aria-label="Daily ad filters">
        {filters.map(f=><button key={f} onClick={()=>choose(f)} aria-pressed={f===filter}>{f} · {count(f)}</button>)}
      </div>
      {!shown.length && <p>No matching ads in this check.</p>}
      <div className={styles.list}>
        {shown.map(({ad,office})=><article key={ad.source}>
          <button className={styles.office} onClick={()=>open(ad.office)}>
            <strong>{office.practice_name} →</strong>
            <span>{office.address}, {office.city}</span>
          </button>
          <Facts ad={ad}/>
        </article>)}
      </div>
    </details>
  </section>
}

export function OfficeAds({office}:{office:LiveOffice}) {
  const offices=useMemo(()=>[office],[office])
  return <DailyRoles offices={offices}/>
}
